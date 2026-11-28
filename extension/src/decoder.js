(() => {
  "use strict";

  const WAAS = (window.WAAS = window.WAAS || {});

  function isSupported() {
    return (
      typeof VideoDecoder === "function" &&
      typeof EncodedVideoChunk === "function" &&
      typeof MP4Box !== "undefined" &&
      typeof MP4Box.createFile === "function" &&
      typeof OffscreenCanvas === "function"
    );
  }

  function checkAbort(signal) {
    if (signal?.aborted) {
      throw new DOMException("Cancelado por el usuario", "AbortError");
    }
  }

  async function demux(file, signal) {
    checkAbort(signal);

    const buffer = await file.arrayBuffer();

    checkAbort(signal);

    return new Promise((resolve, reject) => {
      const mp4 = MP4Box.createFile();

      let track;
      let description;
      const samples = [];

      mp4.onError = (error) => {
        reject(new Error(String(error)));
      };

      mp4.onReady = (info) => {
        try {
          track = info.videoTracks[0];

          if (!track) {
            throw new Error("El MP4 no contiene video");
          }

          if (!/^avc[13]\./i.test(track.codec)) {
            throw new Error("Codec no soportado por este motor");
          }

          const trak = mp4.getTrackById(track.id);

          const entries = trak.mdia.minf.stbl.stsd.entries;

          const avcC = entries.find((entry) => entry.avcC)?.avcC;

          if (!avcC) {
            throw new Error("No se encontró avcC");
          }

          const stream = new MP4Box.DataStream(
            undefined,
            0,
            MP4Box.DataStream.BIG_ENDIAN,
          );

          avcC.write(stream);

          description = new Uint8Array(
            stream.buffer,
            8,
            stream.position - 8,
          ).slice();

          mp4.setExtractionOptions(track.id, null, { nbSamples: 100 });

          mp4.start();
        } catch (error) {
          reject(error);
        }
      };

      mp4.onSamples = (id, user, batch) => {
        samples.push(...batch);
      };

      try {
        buffer.fileStart = 0;

        mp4.appendBuffer(buffer);
        mp4.flush();

        checkAbort(signal);

        if (!track || !samples.length) {
          throw new Error("No se extrajeron muestras");
        }

        resolve({
          track,
          description,
          samples,
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  async function capture(file, start, dur, fps, snap, onProgress, signal) {
    if (!isSupported()) {
      throw new Error("WebCodecs no disponible");
    }

    const begin = performance.now();

    const { track, description, samples } = await demux(file, signal);

    const config = {
      codec: track.codec,
      codedWidth: track.video.width,
      codedHeight: track.video.height,
      description,
    };

    const support = await VideoDecoder.isConfigSupported(config);

    if (!support.supported) {
      throw new Error("Configuración no soportada");
    }

    const count = Math.max(1, Math.round(dur * fps));

    const targets = Array.from(
      { length: count },
      (_, i) => start + (i + 0.5) / fps,
    );

    const slots = [];
    const snapshots = new Set();

    const origin = samples.reduce(
      (min, sample) => Math.min(min, sample.cts / sample.timescale),
      Infinity,
    );

    let decoder;
    let failure;
    let previous = null;
    let previousFrame = null;
    let snapshotsCreated = 0;
    let presented = 0;
    let next = 0;
    let lastTime = -Infinity;
    function materializePrevious() {
      if (!previous && previousFrame) {
        previous = snap(previousFrame);
        snapshots.add(previous);
        snapshotsCreated++;

        previousFrame.close();
        previousFrame = null;
      }

      return previous;
    }

    try {
      decoder = new VideoDecoder({
        output(frame) {
          try {
            checkAbort(signal);

            if (failure) return;

            const time = frame.timestamp / 1e6 - origin;

            if (time < lastTime) {
              throw new Error("Fotogramas fuera de orden");
            }

            lastTime = time;
            presented++;

            while (
              next < count &&
              targets[next] < time &&
              (previous || previousFrame)
            ) {
              const item = materializePrevious();

              item.used = true;
              slots[next++] = item;
            }

            if (next >= count) return;

            if (previousFrame) {
              previousFrame.close();
              previousFrame = null;
            }

            previous = null;
            previousFrame = frame.clone();

            if (onProgress && presented % 10 === 0) {
              onProgress(
                `Decodificando ${next}/${count}`,
                next / count
              );
            }
          } catch (error) {
            failure = error;
          } finally {
            frame.close();
          }
        },

        error(error) {
          failure = error;
        },
      });

      decoder.configure(support.config);

      for (const sample of samples) {
        checkAbort(signal);

        if (failure) throw failure;
        if (next >= count) break;

        while (decoder.decodeQueueSize >= 16 && next < count) {
          await new Promise((resolve) => setTimeout(resolve, 0));

          checkAbort(signal);

          if (failure) throw failure;
        }

        if (next >= count) break;

        decoder.decode(
          new EncodedVideoChunk({
            type: sample.is_sync ? "key" : "delta",

            timestamp: Math.round((sample.cts * 1e6) / sample.timescale),

            duration: Math.round((sample.duration * 1e6) / sample.timescale),

            data: sample.data,
          }),
        );
      }

      await decoder.flush();

      if (failure) throw failure;

      checkAbort(signal);

      if (next < count) {
        const item = materializePrevious();

        if (!item) {
          throw new Error("No se decodificaron cuadros");
        }

        while (next < count) {
          item.used = true;
          slots[next++] = item;
        }
      }

      WAAS.log?.("info", "decoder:resultado", {
        metodo: "webcodecs",
        codec: track.codec,
        muestras: samples.length,
        decodificados: presented,
        cuadros: slots.length,
        ms: Math.round(performance.now() - begin),
        bitmapsCreados: snapshotsCreated,
        bitmapsEvitados: presented - snapshotsCreated,
      });

      return {
        slots,
        presented,
      };
    } catch (error) {
      for (const item of snapshots) {
        item.bmpPromise.then(
          (bmp) => bmp.close(),
          () => { },
        );
      }

      throw error;
    } finally {
      if (previousFrame) {
        previousFrame.close();
        previousFrame = null;
      }
      if (decoder && decoder.state !== "closed") {
        decoder.close();
      }
    }
  }

  WAAS.decoder = {
    isSupported,
    capture,
  };

  WAAS.log?.("info", "decoder:diagnostico", {
    disponible: isSupported(),
  });
})();
