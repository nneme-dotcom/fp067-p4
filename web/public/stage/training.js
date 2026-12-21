/* El campo del simulador del stage dentro de la app.
   La dirección dice qué drills enseñar, en orden y con sus minutos:
     stage/index.html?drills=mobility:5,pepper-traditional:7,sixes-pass-bonus:25
   Se carga después de data.js y antes de app.js: cambia las sesiones del stage por una sola,
   la del entrenamiento, y el simulador hace el resto (un solo campo; al elegir otro drill cambia la animación). */
(function () {
  // En la app algunos drills tienen otro id que en el simulador
  const SAME_DRILL = {
    'ball-control-x': 'control-x',
    'ball-control-y': 'control-y',
    'whistle-chase-jog': 'whistle-jog',
    'throw-run-bounce-catch': 'throw-run-catch',
    'jump-sync': 'jumpsync',
    'side-out-circuit': 'side-out',
  };

  const params = new URLSearchParams(location.search);
  const wanted = (params.get('drills') || '').split(',').filter(Boolean).map((part) => {
    const [id, minutes] = part.split(':');
    return { anim: SAME_DRILL[id] || id, mins: Number(minutes) || 10 };
  });

  // Cada drill sale de la primera sesión del stage que lo tiene; los minutos son los del entrenamiento
  const all = SESS.flatMap((session) => session.blocks);
  const blocks = wanted
    .map((drill) => {
      const block = all.find((b) => b.anim === drill.anim);
      return block ? { ...block, mins: drill.mins } : null;
    })
    .filter(Boolean);

  if (blocks.length) {
    SESS.splice(0, SESS.length, {
      id: 'training', short: '', date: '', start: params.get('start') || '18:00', week: '',
      title: 'Training', goal: '', focus: [], observed: false, exam: false, blocks,
    });
  }

  // Sin la cabecera del stage: la página de la app ya dice qué entrenamiento es
  document.documentElement.classList.add('solo', 'in-app');
  const style = document.createElement('style');
  style.textContent = '.in-app .top{display:none}.in-app .app{padding-top:0}';
  document.head.appendChild(style);
})();
