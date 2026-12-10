# Decisión: mono-repo o multi-repo

- **Fecha:** 2026-12-09
- **Participantes:** Chair, Pragmatist, Skeptic
- **Estado:** aceptada. Se revisa el 2027-03 (ver "Qué queda abierto").

## Decisión

**Forvia sigue siendo multi-repo:** Forvia, forvia-core y forvia-landing quedan separados. No se fusiona ninguno.

Pero no se queda como está. El multi-repo tiene un punto ciego en producción: la versión de core que corre en prod no está en ningún repo. Ese punto ciego se arregla primero.

## Por qué

Por orden de peso:

1. **La AGPL de forvia-core lo hace operativamente necesario.**
   - forvia-core es AGPL-3.0 (código heredado de openGym). Forvia es PolyForm Noncommercial (README §License, NOTICE.md). El split del PR #8 se hizo por este motivo.
   - Un monorepo con un `LICENSE` por directorio sería legal. El problema es práctico: la AGPL obliga a ofrecer el código del servicio, y un repo público aparte lo cumple sin esfuerzo. En un monorepo habría que hacer público también el código PolyForm, o mantener un mirror solo de core.
2. **Medido, casi ningún cambio cruza repos.**
   - De los PRs fusionados recientes que no son de bots (8 en Forvia y 4 en core), ninguno de código tuvo un PR gemelo en el otro repo.
   - Los únicos temas que tocaron los dos repos fueron de documentación (CLAUDE.md, Forvia #30 / core #12) y de configuración de deploy.
   - El dolor que justificaría un monorepo no existe hoy.
3. **El acoplamiento es un contrato HTTP estrecho y conocido.**
   - Forvia solo habla con core por `/internal/*`, con `CORE_URL`.
   - Eso se protege con tests de contrato, no poniendo el código en el mismo repo.
4. **El pipeline actual funciona, y migrarlo es arriesgado.**
   - Hoy cada repo publica su release en GHCR y se despliega solo, con `FORVIA_VERSION` y `CORE_VERSION` independientes.
   - Un monorepo obliga a reescribir `docker-publish.yml`, los tags, los milestones y Renovate/Dependabot. Son semanas de trabajo.
   - Y el primer deploy sería arriesgado: si sale mal, caen `api` y `core-api` a la vez.

## Acciones (por prioridad)

Coste estimado: **3–4 días**. Cada acción sigue el flujo issue → rama → PR de CLAUDE.md, con su issue en el milestone abierto.

1. **Llevar el pin de core al repo de Forvia.**
   - Hoy `CORE_VERSION` solo existe en `/home/server/services/forvia-prod/.env`, en el servidor. Ningún CI sabe qué core corre en prod, y Renovate no puede bumpearlo.
   - Crear un fichero versionado (p. ej. `docker/prod/core-version`). El job `deploy` de `docker-publish.yml` lo escribe en `.env`, igual que hace con `FORVIA_VERSION`.
   - Esto toca el pipeline de prod: hace falta un backup antes del release, según CLAUDE.md, y comprobar después que el `.env` y `core-api` quedan bien.
   - Es la base de las acciones 2 y 3.
2. **Test de contrato en el CI de Forvia** (`test.yml`).
   - Un job que arranque la imagen real `ghcr.io/nebula-syst/forvia-core:<pin>` con Postgres y pase por ella los tests de `/internal/*`.
   - `api/test/fake-core.mjs` se queda para los tests rápidos. El job sustituye al "keep the two in step" manual.
3. **Renovate abre el PR del bump del pin** cuando core publique una release. El test de contrato prueba cada core nuevo antes de que llegue a prod.
4. **Perfil de dev "core desde imagen"** en `docker/dev`.
   - Hoy `docker/dev/run.sh` exige tener levantado el stack dev de un checkout de forvia-core (`require_core`).
   - El perfil levanta `db` y `core-api` desde GHCR, para quien no toca core.
5. **Etiqueta `cross-repo`** y una plantilla de issue con enlaces obligatorios a las issues gemelas de los otros repos. Así queda contabilidad para la revisión.

## Opciones que perdieron

- **Monorepo completo (Forvia + core + landing).**
  - Choca con la publicación AGPL de core.
  - Rompe el modelo de "un milestone y una release por producto". Haría falta una versión única (y se pierde el deploy independiente de core) o tags por componente (y se pierde casi toda la ventaja).
  - Cuesta semanas, más un deploy arriesgado, para resolver un dolor que no medimos.
- **Monorepo Forvia + core, dejando fuera la landing.** Tiene los mismos problemas de AGPL y versionado. Su único argumento fuerte, tener una sola fuente de verdad para las versiones, lo resuelve la acción 1 sin fusionar.
- **Multi-repo sin cambios.** Deja el pin de core oculto en el servidor, el mismo tipo de estado no versionado que causó el incidente que describe CLAUDE.md. También deja el fake de core sincronizándose a mano.
- **Publicar un schema del contrato desde core.** Crea un artefacto nuevo que mantener, y aun así deja dos cosas que pueden divergir. Arrancar la imagen real es más barato y más fiable.
- **Una matriz de compatibilidad declarada a mano.** Sería otra sincronización manual. El pin versionado más el test de contrato ya son la compatibilidad declarada.
- **Fusionar automáticamente cuando salten los disparadores** (propuesta R1 del Skeptic). Se descarta porque un desfase de versiones en prod se arregla endureciendo el pin y el contrato, no fusionando. Mientras core se despliegue aparte, un monorepo no lo impediría.

## Qué queda abierto

- **¿La imagen de core en GHCR es accesible?** Hay que comprobar que `forvia-core` se puede leer desde Actions de Forvia (`GITHUB_TOKEN` y paquete enlazado a la org) y desde máquinas de dev. Si no, las acciones 2 y 4 necesitan un token o que el paquete sea público.
- **Formato y ubicación exactos del pin** (fichero suelto o compose de prod) y si Renovate lo detecta con un `regexManager`. Se decide en la issue de la acción 1.
- **Revisión fechada: 2027-03.** Con `gh issue list --label cross-repo` y `gh pr list`, se reabre el debate solo si se cumplen **las dos** condiciones:
  - más del 30 % de los PRs sin bots tienen gemelo en otro repo, o aparece código compartido copiado entre repos;
  - **y además** el split de licencias está resuelto (por ejemplo, core reescrito o relicenciado).
  - Si en 2027-03 no hay datos suficientes, se decide igualmente con lo que haya; no se pospone.
- **Un incidente en prod por desfase Forvia/core** obliga a revisar el pin y el test de contrato, no a fusionar.
- **forvia-landing queda fuera del debate:** no comparte código ni ciclo de vida con la app.
