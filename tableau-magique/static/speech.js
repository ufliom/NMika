/* Écoute du prof : reconnaissance vocale du navigateur (Chrome / Edge) + niveau du micro. */
(function () {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  function create({ onInterim, onFinal, onError, onLevel }) {
    let rec = null;
    let active = false;
    let audio = null;

    async function startLevel() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        ctx.createMediaStreamSource(stream).connect(analyser);
        const data = new Uint8Array(analyser.fftSize);
        audio = { stream, ctx, raf: 0 };
        const loop = () => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (const v of data) sum += (v - 128) * (v - 128);
          onLevel(Math.min(1, Math.sqrt(sum / data.length) / 40));
          audio.raf = requestAnimationFrame(loop);
        };
        loop();
      } catch (e) { /* pas d'indicateur de niveau, ce n'est pas grave */ }
    }

    function stopLevel() {
      if (!audio) return;
      cancelAnimationFrame(audio.raf);
      audio.stream.getTracks().forEach((t) => t.stop());
      audio.ctx.close();
      audio = null;
      onLevel(0);
    }

    function start() {
      if (!Recognition) {
        onError("Ce navigateur ne sait pas écouter. Utilise Chrome ou Edge, ou tape ton texte avec le bouton clavier.");
        return false;
      }
      active = true;
      rec = new Recognition();
      rec.lang = "fr-FR";
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) onFinal(r[0].transcript.trim());
          else interim += r[0].transcript;
        }
        onInterim(interim.trim());
      };
      rec.onerror = (e) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          active = false;
          onError("Accès au micro refusé. Autorise le micro dans la barre d'adresse du navigateur.");
        } else if (e.error === "network") {
          onError("La reconnaissance vocale a besoin d'internet.");
        }
      };
      // Chrome coupe l'écoute après un silence : on relance tant que le cours continue.
      rec.onend = () => { if (active) setTimeout(() => { try { rec.start(); } catch (e) {} }, 150); };
      try { rec.start(); } catch (e) {}
      startLevel();
      return true;
    }

    function stop() {
      active = false;
      if (rec) { rec.onend = null; try { rec.stop(); } catch (e) {} }
      stopLevel();
      onInterim("");
    }

    return { start, stop, get active() { return active; }, supported: !!Recognition };
  }

  window.TMSpeech = { create };
})();
