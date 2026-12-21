# VetAnatoPlay

Plataforma web de aprendizaje mediante imágenes interactivas, inspirada funcionalmente en Seterra y diseñada inicialmente para anatomía veterinaria.

## Estado actual — Etapa 1

- Navegación general.
- Biblioteca jerárquica de carpetas.
- Carpetas anidadas sin profundidad rígida a nivel lógico.
- Crear, renombrar, mover y eliminar carpetas.
- Crear, renombrar, mover y eliminar mapas.
- Carpetas y mapas pueden convivir en el mismo nivel.
- Persistencia local mediante `localStorage`.
- Diseño responsive oscuro/violeta.
- Datos demo fácilmente eliminables.
- Pruebas automatizadas de la lógica principal.

## Ejecutar

```bash
python -m http.server 8080
```

Luego abrir `http://localhost:8080`.

## Probar

```bash
npm test
npm run check
```

## Arquitectura

Frontend en HTML, CSS y JavaScript nativo con módulos ES. La persistencia está aislada de la UI para sustituir `localStorage` por Supabase durante la integración remota. No se usan frameworks pesados.

La siguiente etapa incorpora carga y edición real de imagen, marcadores relativos, asociaciones, líneas indicadoras, zoom y desplazamiento.
