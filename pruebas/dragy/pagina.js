'use strict';
// La página: conecta, enseña lo que se mide cada medio segundo y deja copiarlo. Con ?simulado, sin Dragy.
(function () {
    const { Medida } = window.Dragy, { conecta } = window.Conexion;
    const es = (id) => document.getElementById(id), pasos = Array.from(es('pasos').children);
    const REFRESCO_MS = 500, DICE = { bien: 'Bien', mal: 'No llega', falta: 'Falta' };
    const PASOS = {
        elige: 'Elige tu Dragy en la lista del navegador. Su nombre empieza por DRG.', conecta: 'Conectando…',
        saluda: 'Saludando al Dragy…', recibe: 'Recibiendo. Déjalo quieto un minuto junto a una ventana, o al aire libre.',
    };
    const simulado = new URLSearchParams(location.search).has('simulado');
    const bluetooth = simulado ? window.Falso.falso({}) : navigator.bluetooth;
    let medida = new Medida(), conexion = null, reloj = null, paso = null;

    function di(texto, mal, causa) {
        es('estado').textContent = texto; es('estado').classList.toggle('mal', Boolean(mal));
        es('detalle').hidden = !causa; es('detalle').textContent = causa ? 'Detalle: ' + causa.name + ': ' + causa.message : '';
    }

    function marca(mal) {
        const va = pasos.findIndex((li) => li.dataset.paso === paso);
        pasos.forEach((li, i) => { li.className = i < va || (i === va && paso === 'recibe' && !mal) ? 'hecho' : i > va ? '' : mal ? 'mal' : 'ahora'; });
    }

    function pinta() {
        const r = medida.resumen();
        es('hz').textContent = r && r.hz ? String(r.hz).replace('.', ',') : '0'; es('hz').classList.toggle('nada', !(r && r.hz));
        es('juicio').replaceChildren(...medida.juicio().map((j) => {
            const fila = document.createElement('div'), pon = (que, texto, clase) => { const e = document.createElement(que); e.textContent = texto; e.className = clase || ''; return e; };
            fila.append(pon('dt', j.que), pon('dd', DICE[j.estado], j.estado), pon('dd', j.texto));
            return fila;
        }));
        if (conexion) es('resultado').textContent = medida.texto(conexion.datos);
        es('copia').disabled = !conexion;
    }

    function para(texto, mal, causa) {
        clearInterval(reloj); reloj = null; marca(mal); di(texto, mal, causa); pinta();
        es('conecta').textContent = 'Volver a conectar'; es('conecta').disabled = false;
    }

    async function empieza() {
        const nueva = new Medida(); medida = nueva; conexion = null; es('resultado').textContent = 'Aparece al conectar.'; pinta();
        es('conecta').disabled = true;
        try {
            const hecha = await conecta(bluetooth, {
                paso: (p) => { paso = p; marca(false); di(PASOS[p]); }, llega: (bytes, t) => nueva.llega(bytes, t),
                corte: () => para('El Dragy ha cortado la conexión. Lo medido hasta ahora sigue abajo.', true),
            });
            conexion = hecha; pinta();
            reloj = setInterval(pinta, REFRESCO_MS); es('conecta').textContent = 'Desconectar'; es('conecta').disabled = false;
        } catch (e) { para(e.message, true, e.causa); }
    }

    es('conecta').addEventListener('click', () => {
        if (!reloj) { empieza(); return; }
        conexion.corta(); para('Desconectado. El móvil ya puede usar el Dragy.', false);
    });
    es('copia').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(es('resultado').textContent); es('copia').textContent = 'Copiado'; } catch (e) { es('copia').textContent = 'Selecciónalo y cópialo a mano'; }
        setTimeout(() => { es('copia').textContent = 'Copiar resultado'; }, 2500);
    });
    window.addEventListener('pagehide', () => { if (conexion) conexion.corta(); });
    es('simulado').hidden = !simulado;
    pinta();
}());
