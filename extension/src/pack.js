(() => {
    "use strict";

    const WAAS = (window.WAAS = window.WAAS || {});

    const DB_NAME = "WAAS_SOUND_PACKS";
    const DB_VERSION = 1;
    const PACK_FORMAT = "waas-sound-pack";
    const PACK_VERSION = 1;
    const MAX_PACK_SIZE = 50 * 1024 * 1024;
    const MAX_PACK_STICKERS = 100;
    const MAX_MEDIA_SIZE = 1000000;

    let dbPromise = null;

    function openDB() {
        if (dbPromise) return dbPromise;

        dbPromise = new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, DB_VERSION);

            request.onupgradeneeded = () => {
                const db = request.result;

                if (!db.objectStoreNames.contains("packs")) {
                    db.createObjectStore("packs", {
                        keyPath: "id"
                    });
                }

                if (!db.objectStoreNames.contains("stickers")) {
                    const store = db.createObjectStore("stickers", {
                        keyPath: "id"
                    });

                    store.createIndex("packId", "packId", {
                        unique: false
                    });
                }
            };

            request.onsuccess = () => {
                const db = request.result;

                db.onversionchange = () => {
                    db.close();
                    dbPromise = null;
                };

                resolve(db);
            };

            request.onerror = () => {
                reject(request.error);
            };
        }).catch(error => {
            dbPromise = null;
            throw error;
        });

        return dbPromise;
    }
    function requestResult(request) {
        return new Promise((resolve, reject) => {
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async function transaction(stores, mode, action) {
        const db = await openDB();
        const tx = db.transaction(stores, mode);

        const completed = new Promise((resolve, reject) => {
            tx.oncomplete = () => resolve();
            tx.onabort = () => reject(tx.error || new Error("Transacción cancelada"));
            tx.onerror = () => reject(tx.error);
        });

        try {
            const result = await action(tx);
            await completed;
            return result;
        } catch (error) {
            try {
                tx.abort();
            } catch { }

            await completed.catch(() => { });
            throw error;
        }
    }

    async function createPack(name, description = "") {
        name = String(name || "").trim();

        if (!name || name.length > 128) {
            throw new Error("El nombre debe tener entre 1 y 128 caracteres");
        }

        const pack = {
            id: crypto.randomUUID(),
            name,
            description: String(description).trim().slice(0, 256),
            cover: null,
            stickerCount: 0,
            createdAt: Date.now(),
            updatedAt: Date.now()
        };

        await transaction(["packs"], "readwrite", tx =>
            requestResult(tx.objectStore("packs").add(pack))
        );

        return pack;
    }

    async function getPacks() {
        const packs = await transaction(["packs"], "readonly", tx =>
            requestResult(tx.objectStore("packs").getAll())
        );

        return packs.sort((a, b) => b.updatedAt - a.updatedAt);
    }

    async function getPack(id) {
        return transaction(["packs"], "readonly", tx =>
            requestResult(tx.objectStore("packs").get(id))
        );
    }

    async function updatePack(id, changes = {}) {
        return transaction(["packs"], "readwrite", async tx => {
            const store = tx.objectStore("packs");
            const pack = await requestResult(store.get(id));

            if (!pack) {
                throw new Error("Paquete no encontrado");
            }

            if (changes.name !== undefined) {
                const name = String(changes.name).trim();

                if (!name || name.length > 128) {
                    throw new Error("El nombre debe tener entre 1 y 128 caracteres");
                }

                pack.name = name;
            }

            if (changes.description !== undefined) {
                pack.description = String(changes.description).trim().slice(0, 256);
            }

            pack.updatedAt = Date.now();

            await requestResult(store.put(pack));

            return pack;
        });
    }

    async function deletePack(id) {
        return transaction(
            ["packs", "stickers"],
            "readwrite",
            async tx => {
                const packs = tx.objectStore("packs");
                const stickers = tx.objectStore("stickers");

                const keys = await requestResult(
                    stickers.index("packId").getAllKeys(id)
                );

                for (const key of keys) {
                    await requestResult(stickers.delete(key));
                }

                await requestResult(packs.delete(id));

                return true;
            }
        );
    }

    async function addSticker(packId, result, name = "") {
        if (!(result?.webp instanceof Blob) || !result.webp.size) {
            throw new Error("El sticker no contiene una imagen válida");
        }

        if (!(result?.ogg instanceof Blob) || !result.ogg.size) {
            throw new Error("El sticker no contiene un audio válido");
        }

        if (!result.info?.soundSha256) {
            throw new Error("El sticker no contiene el hash del audio");
        }

        if (result.webp.size > MAX_MEDIA_SIZE || result.ogg.size > MAX_MEDIA_SIZE) {
            throw new Error("El archivo multimedia supera 1 MB");
        }
        const webpBytes = new Uint8Array(await result.webp.arrayBuffer());
        const oggBytes = new Uint8Array(await result.ogg.arrayBuffer());
        validateMedia(webpBytes, oggBytes);
        if (!(await verifyAudioHash(oggBytes, result.info.soundSha256))) {
            throw new Error("Hash de audio incorrecto");
        }
        validateInfo(result.info);
        const sticker = {
            id: crypto.randomUUID(),
            packId,
            name: String(name || "").trim().slice(0, 128) || "Sticker sin nombre",
            webp: result.webp,
            ogg: result.ogg,
            soundSha: result.info.soundSha256,
            info: structuredClone(result.info),
            createdAt: Date.now(),
            updatedAt: Date.now()
        };

        return transaction(
            ["packs", "stickers"],
            "readwrite",
            async tx => {
                const packs = tx.objectStore("packs");
                const stickers = tx.objectStore("stickers");

                const pack = await requestResult(packs.get(packId));

                if (!pack) {
                    throw new Error("Paquete no encontrado");
                }

                const index = stickers.index("packId");
                if (await requestResult(index.count(packId)) >= MAX_PACK_STICKERS) {
                    throw new Error("Máximo 100 stickers por colección");
                }
                let total = sticker.webp.size + sticker.ogg.size;
                await new Promise((resolve, reject) => {
                    const req = index.openCursor(IDBKeyRange.only(packId));
                    req.onerror = () => reject(req.error);
                    req.onsuccess = () => {
                        const cursor = req.result;
                        if (!cursor) return resolve();
                        total += cursor.value.webp.size + cursor.value.ogg.size;
                        if (total > MAX_PACK_SIZE - MAX_MEDIA_SIZE) return reject(new Error("La colección supera el espacio disponible para exportar"));
                        cursor.continue();
                    };
                });
                await requestResult(stickers.add(sticker));

                pack.stickerCount = await requestResult(
                    stickers.index("packId").count(packId)
                );

                pack.updatedAt = Date.now();

                await requestResult(packs.put(pack));

                return sticker;
            }
        );
    }

    async function getStickers(packId) {
        const stickers = await transaction(
            ["stickers"],
            "readonly",
            tx => requestResult(
                tx.objectStore("stickers")
                    .index("packId")
                    .getAll(packId)
            )
        );

        return stickers.sort(
            (a, b) => a.createdAt - b.createdAt
        );
    }

    async function getStickerSummaries(packId) {
        return transaction(
            ["stickers"],
            "readonly",
            tx => new Promise((resolve, reject) => {
                const summaries = [];

                const request = tx.objectStore("stickers")
                    .index("packId")
                    .openCursor(IDBKeyRange.only(packId));

                request.onsuccess = () => {
                    const cursor = request.result;

                    if (!cursor) {
                        summaries.sort(
                            (a, b) => a.createdAt - b.createdAt
                        );

                        resolve(summaries);
                        return;
                    }

                    const s = cursor.value;

                    summaries.push({
                        id: s.id,
                        packId: s.packId,
                        name: s.name,
                        info: s.info,
                        webpBytes: s.webp.size,
                        oggBytes: s.ogg.size,
                        createdAt: s.createdAt
                    });

                    cursor.continue();
                };

                request.onerror = () => {
                    reject(request.error);
                };
            })
        );
    }
    async function getSticker(id) {
        return transaction(
            ["stickers"],
            "readonly",
            tx => requestResult(
                tx.objectStore("stickers").get(id)
            )
        );
    }

    async function deleteSticker(id) {
        return transaction(
            ["packs", "stickers"],
            "readwrite",
            async tx => {
                const packs = tx.objectStore("packs");
                const stickers = tx.objectStore("stickers");

                const sticker = await requestResult(
                    stickers.get(id)
                );

                if (!sticker) {
                    return false;
                }

                await requestResult(stickers.delete(id));

                const pack = await requestResult(
                    packs.get(sticker.packId)
                );

                if (pack) {
                    pack.stickerCount = await requestResult(
                        stickers.index("packId").count(pack.id)
                    );

                    pack.updatedAt = Date.now();

                    await requestResult(packs.put(pack));
                }

                return true;
            }
        );
    }

    function getZipLibrary() {
        if (!window.fflate) throw new Error("La biblioteca fflate no está disponible");
        return window.fflate;
    }

    async function verifyAudioHash(bytes, expectedHash) {
        const digest = await crypto.subtle.digest("SHA-256", bytes);
        return btoa(String.fromCharCode(...new Uint8Array(digest))) === expectedHash;
    }

    function validateMedia(webp, ogg) {
        const text = (bytes, start, end) => String.fromCharCode(...bytes.subarray(start, end));
        if (webp.length < 12 || webp.length > MAX_MEDIA_SIZE || text(webp, 0, 4) !== "RIFF" || text(webp, 8, 12) !== "WEBP") {
            throw new Error("Archivo WebP inválido");
        }
        if (ogg.length < 27 || ogg.length > MAX_MEDIA_SIZE || text(ogg, 0, 4) !== "OggS") {
            throw new Error("Archivo OGG inválido");
        }
    }

    function validateInfo(info) {
        if (!info || typeof info !== "object" || Array.isArray(info) ||
            !Number.isFinite(info.segundosAudio) || info.segundosAudio <= 0 ||
            !Number.isInteger(info.lado) || info.lado < 1 || info.lado > 512 ||
            typeof info.isAnimated !== "boolean") {
            throw new Error("Metadatos multimedia inválidos");
        }
    }

    function validatePack(manifest) {
        if (!manifest || manifest.format !== PACK_FORMAT || manifest.version !== PACK_VERSION) {
            throw new Error("Formato de paquete incompatible");
        }
        if (typeof manifest.pack?.name !== "string" || !manifest.pack.name.trim() || manifest.pack.name.length > 128) {
            throw new Error("Nombre de paquete inválido");
        }
        if (!Array.isArray(manifest.stickers) || !manifest.stickers.length || manifest.stickers.length > MAX_PACK_STICKERS) {
            throw new Error("Cantidad de stickers inválida");
        }
        for (let i = 0; i < manifest.stickers.length; i++) {
            const s = manifest.stickers[i];
            if (!s || typeof s.name !== "string" || s.name.length > 128 ||
                s.webp !== `stickers/${i}.webp` || s.ogg !== `stickers/${i}.ogg` ||
                typeof s.soundSha !== "string" || !/^[A-Za-z0-9+/]{43}=$/.test(s.soundSha) ||
                !s.info || s.info.soundSha256 !== s.soundSha) {
                throw new Error(`Sticker ${i + 1} inválido`);
            }
            validateInfo(s.info);
        }
        return true;
    }

    async function exportPack(packId) {
        const zip = getZipLibrary();
        const { pack, stickers } = await transaction(["packs", "stickers"], "readonly", async tx => {
            const pack = await requestResult(tx.objectStore("packs").get(packId));
            if (!pack) throw new Error("Paquete no encontrado");
            const index = tx.objectStore("stickers").index("packId");
            const count = await requestResult(index.count(packId));
            if (count > MAX_PACK_STICKERS) throw new Error("Demasiados stickers para exportar");
            return { pack, stickers: await requestResult(index.getAll(packId)) };
        });
        if (!stickers.length) throw new Error("El paquete está vacío");
        if (stickers.reduce((total, s) => total + s.webp.size + s.ogg.size, 0) > MAX_PACK_SIZE) {
            throw new Error("El paquete supera los 50 MB");
        }
        const files = Object.create(null);
        const manifest = {
            format: PACK_FORMAT, version: PACK_VERSION, exportedAt: Date.now(),
            pack: { name: pack.name, description: pack.description || "" }, stickers: []
        };
        stickers.sort((a, b) => a.createdAt - b.createdAt);
        for (let i = 0; i < stickers.length; i++) {
            const sticker = stickers[i];
            const webp = new Uint8Array(await sticker.webp.arrayBuffer());
            const ogg = new Uint8Array(await sticker.ogg.arrayBuffer());
            validateMedia(webp, ogg);
            if (!(await verifyAudioHash(ogg, sticker.soundSha))) throw new Error(`Audio dañado: ${sticker.name}`);
            const webpPath = `stickers/${i}.webp`;
            const oggPath = `stickers/${i}.ogg`;
            files[webpPath] = webp;
            files[oggPath] = ogg;
            manifest.stickers.push({ name: sticker.name, webp: webpPath, ogg: oggPath, soundSha: sticker.soundSha, info: sticker.info });
        }
        validatePack(manifest);
        files["manifest.json"] = zip.strToU8(JSON.stringify(manifest));
        if (files["manifest.json"].length > MAX_MEDIA_SIZE) throw new Error("Manifiesto demasiado grande");
        const archive = zip.zipSync(files, { level: 0 });
        if (archive.length > MAX_PACK_SIZE) throw new Error("El archivo supera los 50 MB");
        return new Blob([archive], { type: "application/zip" });
    }

    async function importPack(file) {
        const zip = getZipLibrary();
        if (!(file instanceof Blob) || !file.size || file.size > MAX_PACK_SIZE) {
            throw new Error("Archivo inválido o demasiado grande");
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        let totalSize = 0;
        let entries = 0;
        const names = new Set();
        const files = zip.unzipSync(bytes, {
            filter(entry) {
                entries++;
                totalSize += entry.originalSize;
                if (entries > MAX_PACK_STICKERS * 2 + 1 || totalSize > MAX_PACK_SIZE ||
                    entry.compression !== 0 || entry.size !== entry.originalSize || names.has(entry.name)) {
                    throw new Error("Contenido ZIP no permitido");
                }
                names.add(entry.name);
                if ((entry.name !== "manifest.json" && !/^stickers\/\d+\.(webp|ogg)$/.test(entry.name)) ||
                    entry.originalSize > MAX_MEDIA_SIZE) throw new Error("Archivo interno inválido");
                return true;
            }
        });
        if (!files["manifest.json"]) throw new Error("El paquete no contiene manifiesto");
        const manifest = JSON.parse(zip.strFromU8(files["manifest.json"]));
        validatePack(manifest);
        if (Object.keys(files).length !== manifest.stickers.length * 2 + 1) throw new Error("Contenido del paquete inconsistente");
        const now = Date.now();
        const pack = {
            id: crypto.randomUUID(), name: manifest.pack.name.trim(),
            description: String(manifest.pack.description || "").slice(0, 256),
            cover: null, stickerCount: manifest.stickers.length, createdAt: now, updatedAt: now
        };
        const records = [];
        for (const s of manifest.stickers) {
            const webp = files[s.webp];
            const ogg = files[s.ogg];
            if (!webp || !ogg) throw new Error(`Archivos faltantes: ${s.name}`);
            validateMedia(webp, ogg);
            if (!(await verifyAudioHash(ogg, s.soundSha))) throw new Error(`Hash de audio incorrecto: ${s.name}`);
            records.push({
                id: crypto.randomUUID(), packId: pack.id, name: s.name,
                webp: new Blob([webp], { type: "image/webp" }),
                ogg: new Blob([ogg], { type: "audio/ogg; codecs=opus" }),
                soundSha: s.soundSha,
                info: { ...s.info, webpBytes: webp.length, oggBytes: ogg.length },
                createdAt: now, updatedAt: now
            });
        }
        await transaction(["packs", "stickers"], "readwrite", async tx => {
            await requestResult(tx.objectStore("packs").add(pack));
            const store = tx.objectStore("stickers");
            for (const sticker of records) await requestResult(store.add(sticker));
        });
        return pack;
    }

    WAAS.packs = {
        openDB,

        // Gestión de paquetes
        createPack,
        getPacks,
        getPack,
        updatePack,
        deletePack,

        // Gestión de stickers
        addSticker,
        getStickers,
        getStickerSummaries,
        getSticker,
        deleteSticker,

        // Compartir paquetes
        exportPack,
        importPack
    };
})();