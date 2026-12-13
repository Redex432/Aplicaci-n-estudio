# Estudio Quest ⚔️📚

App de estudio (PWA) con estética píxel de videojuego retro, basada en métodos con respaldo científico:

- **Repetición espaciada** (algoritmo SM-2 simplificado, estilo Anki) para memorizar a largo plazo.
- **Técnica Pomodoro** para bloques de concentración con descansos.
- **División del curso** en asignaturas → temas con progreso visible (efecto de progreso y metas claras).
- **Gamificación**: XP, niveles, monedas, rachas diarias, misiones y logros (motivación y hábito).
- **Planificación de exámenes** como "jefes finales" con cuenta atrás.

Todo se guarda **en tu dispositivo** (localStorage). Sin cuentas, sin servidores. Para pasar el progreso entre dispositivos: **Ajustes → Copiar código de progreso** en uno y **Pegar código de otro dispositivo** en el otro (o exportar/importar JSON).

## Funciones

| Zona | Qué hace |
| --- | --- |
| 🗺️ Aventura | Panel principal: héroe, XP, racha, misiones diarias y actividad de la semana |
| 🗓️ Semana | Planificador: genera qué estudiar cada día (misiones pendientes + temas que faltan antes de cada examen) o añade bloques a mano |
| 📚 Mundos | Asignaturas y temas; marca temas como aprendidos para conquistar el mundo |
| ⚔️ Misiones | Tareas y deberes con fecha límite y recompensa de XP por dificultad |
| 🧠 Entrenar | Pomodoro + Dojo de tarjetas (repetición espaciada) + Modo examen (test con tus tarjetas; los fallos vuelven al repaso del día) |
| 👹 Jefes | Exámenes con cuenta atrás |
| 🏆 Logros | Insignias por hitos de estudio |

## Ejecutar

Es una app 100 % estática. Cualquiera de estas opciones vale:

```bash
# Python
python3 -m http.server 8080

# Node
npx serve .
```

Abre `http://localhost:8080`. También funciona desplegada en GitHub Pages tal cual (rutas relativas).

## Instalar como app

En Chrome/Edge (escritorio o Android): menú → "Instalar app". En iOS: Compartir → "Añadir a pantalla de inicio".

## Estructura

```
index.html            Punto de entrada
css/styles.css        Estilo píxel (bordes NES, paleta PICO-8, fuente Press Start 2P)
js/store.js           Estado + persistencia localStorage + código de progreso
js/gamify.js          XP, niveles, rachas, misiones diarias, logros, SM-2
js/planner.js         Planificador semanal automático
js/quiz.js            Generador de exámenes tipo test
js/ui.js              Helpers de UI (paneles, barras, modales, toasts)
js/app.js             Router de pantallas y lógica de cada zona
js/sw.js              Service worker (offline)
icons/                Iconos píxel generados
scripts/make_icons.py Generador de iconos PNG (píxel art → PNG con zlib)
```
