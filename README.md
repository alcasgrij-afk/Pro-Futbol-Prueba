# Pro Futbol Antigua

Sistema de Reservas, Pagos y Gestion Deportiva. Este repositorio contiene el
codigo completo del Plan de Desarrollo Tecnico (Fases 1-5): chatbot web con
maquina de estados, reservas con disponibilidad en tiempo real, pago en linea
por redireccion (BAC/NeoNet), torneos, academia, reportes con exportacion
Excel/PDF, y panel administrativo.

---

## 1. Que hay en este repositorio

```
profutbol-antigua/
├── apps/
│   ├── api/          Backend NestJS (chatbot web, reservas, pagos, torneos, academia, reportes, panel admin API)
│   └── web/           Panel administrativo en Next.js
├── packages/
│   └── shared-types/   Tipos TypeScript compartidos entre api y web
├── docker-compose.yml       Postgres + Redis para desarrollo local
├── docker-compose.prod.yml  Stack de referencia para produccion
└── .github/workflows/ci.yml Pipeline de CI (lint + test + build)
```





