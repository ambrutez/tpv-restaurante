# TPV Restaurante

Sistema de gestión de pedidos para restaurante. Funciona en local vía web (móvil/tablet).

## Arrancar

```bash
cd tpv
docker compose up -d
```

La aplicación queda accesible en `http://<IP-del-miniPC>` desde cualquier dispositivo de la red.

## Vistas

| URL | Uso |
|-----|-----|
| `/` | Selección de puesto |
| `/camarero` | Gestionar mesas y pedidos |
| `/cocina` | Pantalla de cocina |
| `/barra` | Pantalla de barra |
| `/admin` | Administración y carta |

## Flujo de trabajo

1. **Camarero** abre la mesa → selecciona artículos → envía pedido
2. **Cocina/Barra** recibe los pedidos en tiempo real → marca *Preparando* → marca *Listo*
3. **Camarero** ve la notificación de platos listos → los marca como *Servido*
4. Al final, **Camarero** o **Admin** cobra y cierra la mesa

## Desarrollo local

```bash
# Backend
cd server && npm install && npm run dev

# Frontend (otra terminal)
cd client && npm install && npm run dev
```

## Datos

La base de datos SQLite se guarda en el volumen Docker `tpv_db_data`. Persiste entre reinicios.

Para resetear los datos:
```bash
docker compose down -v
docker compose up -d
```
