# TA-3.2: Sistema de Gestión de Proyectos de Titulación con RLS y MCP

## 📋 Descripción

Este proyecto es una **API REST segura** para la gestión de proyectos de titulación que implementa **Row-Level Security (RLS)** y **auditoría automática** utilizando MySQL 8.0+ y Fastify. Además, incluye un **servidor MCP (Model Context Protocol)** que permite a agentes de IA consultar datos académicos de forma segura respetando las políticas de RLS.

## 🎯 Características Principales

- ✅ **Autenticación JWT** - Sistema de login y registro con tokens seguros
- ✅ **Row-Level Security (RLS)** - Usuarios solo pueden ver datos según su rol
- ✅ **Multi-Rol** - 6 roles diferentes: ESTUDIANTE, TUTOR, DIRECTOR, COORDINADOR, COMITE, DOCENTE_INTEGRACION
- ✅ **Servidor MCP** - Integración con agentes de IA para consultas académicas seguras
- ✅ **Vistas Seguras** - Acceso controlado mediante vistas de base de datos
- ✅ **Validación de Datos** - Esquemas de validación con Zod
- ✅ **CORS Habilitado** - Configurado para integraciones frontend

## 🏗️ Arquitectura del Sistema

### Componentes Principales

```
TA-3.2-FernandoCastillo/
├── src/
│   ├── server.js              # Servidor principal de la API REST
│   ├── mcp.server.js         # Servidor MCP para agentes de IA
│   ├── config/
│   │   └── database.js       # Configuración de conexión a MySQL
│   ├── middleware/
│   │   └── rls.js           # Implementación de Row-Level Security
│   ├── plugin/
│   │   └── auth.js          # Plugin de autenticación JWT
│   └── routes/
│       ├── auth.routes.js    # Rutas de autenticación (login/register)
│       ├── propuesta.routes.js  # Rutas CRUD de propuestas
│       └── avance.routes.js     # Rutas CRUD de avances
├── database/
│   └── rls_setup.sql         # Script de configuración RLS y vistas
├── schema.prisma             # Esquema Prisma (referencia)
├── package.json
├── .env
└── .gitignore
```

## 🔧 Tecnologías Utilizadas

- **Node.js** v16+ - Runtime de JavaScript
- **Fastify** v5.7.1 - Framework web de alto rendimiento
- **MySQL 8.0+** - Sistema de gestión de base de datos
- **Prisma** - ORM (usado solo para schema, queries directos con mysql2)
- **JWT** - Autenticación basada en tokens
- **Bcrypt.js** - Hashing de contraseñas
- **Zod** - Validación de esquemas
- **MCP SDK** - Protocol de comunicación con agentes de IA
- **Dotenv** - Gestión de variables de entorno

## 🚀 Instalación y Configuración

### Prerrequisitos

- Node.js v16+ instalado
- MySQL 8.0+ configurado y ejecutándose
- npm o yarn

### Paso 1: Instalar dependencias

```bash
cd TA-3.2-FernandoCastillo
npm install
```

### Paso 2: Configurar variables de entorno

El archivo `.env` ya está creado. Ajusta las credenciales si es necesario:

```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=root
DB_NAME=proyecto_titulacion

DB_USER_MCP=mcp_agent
DB_PASSWORD_MCP=Agent_Secret_Pass_123!

JWT_SECRET=tu_secreto_super_seguro_cambialo_en_produccion_12345
```

### Paso 3: Configurar base de datos

#### Opción A: Usar Prisma (Recomendado)

```bash
npx prisma db push
```

Esto creará todas las tablas según el `schema.prisma`.

#### Opción B: Manual

Si ya tienes la base de datos creada, solo necesitas ejecutar el script de RLS:

```bash
mysql -u root -p proyecto_titulacion < database/rls_setup.sql
```

Este script creará:
- Funciones auxiliares para RLS
- Vistas seguras (propuestas_secure, avances_secure, etc.)
- Usuario MCP con permisos mínimos

### Paso 4: Iniciar el servidor

**Modo desarrollo:**
```bash
npm run dev
```

**Modo producción:**
```bash
npm start
```

El servidor estará disponible en `http://localhost:3000`

### Paso 5: Iniciar servidor MCP (opcional)

```bash
npm run mcp
```

## 📡 API Endpoints

### Autenticación

#### Registro de Usuario
```http
POST /api/auth/register
Content-Type: application/json

{
  "nombres": "Juan",
  "apellidos": "Pérez",
  "correoInstitucional": "juan.perez@universidad.edu",
  "clave": "contraseña_segura",
  "rol": "ESTUDIANTE",
  "semestre": "Octavo"
}
```

**Roles disponibles:**
- `ESTUDIANTE`
- `TUTOR`
- `DIRECTOR`
- `COORDINADOR`
- `COMITE`
- `DOCENTE_INTEGRACION`

#### Login
```http
POST /api/auth/login
Content-Type: application/json

{
  "correoInstitucional": "juan.perez@universidad.edu",
  "clave": "contraseña_segura"
}
```

**Respuesta:**
```json
{
  "message": "Login exitoso",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "nombres": "Juan",
    "apellidos": "Pérez",
    "correoInstitucional": "juan.perez@universidad.edu",
    "rol": "ESTUDIANTE"
  }
}
```

### Propuestas (Requiere autenticación)

Todas las siguientes rutas requieren el header:
```
Authorization: Bearer <token>
```

#### Obtener Propuestas (con RLS)
```http
GET /api/propuestas
```

**Comportamiento RLS:**
- **ESTUDIANTE**: Solo ve sus propias propuestas
- **TUTOR**: Ve propuestas donde ha revisado avances
- **COMITE**: Ve propuestas que ha evaluado
- **DIRECTOR/COORDINADOR**: Ve todas las propuestas

#### Crear Propuesta
```http
POST /api/propuestas
Content-Type: application/json

{
  "titulo": "Sistema de gestión académica con IA",
  "objetivos": "Desarrollar un sistema que...",
  "problematica": "Actualmente no existe...",
  "areaInvestigacion": "INTELIGENCIA_ARTIFICIAL",
  "alcance": "El proyecto abarcará...",
  "archivoUrl": "https://..."
}
```

#### Actualizar Propuesta
```http
PUT /api/propuestas/:id
Content-Type: application/json

{
  "titulo": "Nuevo título",
  "estado": "APROBADA"
}
```

### Avances (Requiere autenticación)

#### Obtener Avances (con RLS)
```http
GET /api/avances
```

**Comportamiento RLS:**
- **ESTUDIANTE**: Solo ve avances de sus propuestas
- **TUTOR**: Solo ve avances donde es el tutor asignado
- **DOCENTE**: Solo ve avances donde es el docente calificador

#### Crear Avance
```http
POST /api/avances
Content-Type: application/json

{
  "semana": 5,
  "contenido": "Se completó el análisis de requerimientos...",
  "archivoUrl": "https://...",
  "propuestaId": 1,
  "tutorId": 2,
  "docenteId": 3
}
```

## 🔒 Row-Level Security (RLS)

### ¿Cómo funciona?

El sistema implementa RLS en dos capas:

#### 1. Middleware de Aplicación (`src/middleware/rls.js`)

```javascript
// Ejemplo de filtro RLS
const { clause, params } = buildRLSFilter(user, 'propuestas');
// Para un ESTUDIANTE retorna: { clause: "estudiante_id = ?", params: [estudianteId] }
// Para un DIRECTOR retorna: { clause: "1=1", params: [] }
```

#### 2. Vistas Seguras de Base de Datos

```sql
-- Vista que filtra automáticamente por usuario
CREATE OR REPLACE VIEW propuestas_secure AS
SELECT p.* 
FROM propuestas p
INNER JOIN estudiantes e ON p.estudiante_id = e.id
WHERE e.usuario_id = get_current_app_user_id();
```

### Reglas RLS por Entidad

**Propuestas:**
| Rol | Regla de Filtrado |
|-----|-------------------|
| ESTUDIANTE | Solo sus propias propuestas |
| TUTOR | Propuestas con avances que revisa |
| COMITE | Propuestas que ha evaluado |
| DOCENTE | Propuestas con avances que califica |
| DIRECTOR/COORDINADOR | Todas las propuestas |

**Avances:**
| Rol | Regla de Filtrado |
|-----|-------------------|
| ESTUDIANTE | Solo avances de sus propuestas |
| TUTOR | Solo avances donde es tutor asignado |
| DOCENTE | Solo avances donde es docente calificador |
| DIRECTOR/COORDINADOR | Todos los avances |

## 🤖 Servidor MCP (Model Context Protocol)

El servidor MCP permite que agentes de IA consulten datos académicos de forma segura.

### Herramientas Disponibles

#### `db_readonly`
Permite consultas seguras de solo lectura:

**Operaciones:**
- `get_my_propuestas` - Obtener propuestas del usuario
- `get_my_avances` - Obtener avances del usuario
- `get_propuesta_status` - Estado de una propuesta específica
- `get_prerequisitos_status` - Estado de prerequisitos
- `get_avance_details` - Detalles de un avance
- `get_propuesta_summary` - Resumen de propuesta con estadísticas

### Seguridad MCP

1. **Usuario dedicado**: `mcp_agent` con permisos mínimos
2. **Vistas seguras**: Solo accede a vistas `*_secure`
3. **RLS a nivel de DB**: Las vistas filtran por `@app_current_user_id`
4. **Solo lectura**: El agente NO puede modificar datos

```javascript
// Antes de cada consulta se establece la identidad
await connection.execute('SET @app_current_user_id = ?', [user_id]);
```

### Uso del Servidor MCP

1. Iniciar el servidor:
```bash
npm run mcp
```

2. Configurar en Claude Desktop o cliente MCP

3. Ejemplo de consulta:
```
Usuario: "Muéstrame mis propuestas de tesis"
Agente: [Consulta automática a través de MCP con user_id]
```

## 🛡️ Seguridad

### Medidas Implementadas

1. **Hashing de Contraseñas**: Bcrypt con 10 rounds
2. **JWT Tokens**: Firmados con secreto, expiración de 24 horas
3. **RLS en Aplicación**: Filtrado automático por rol
4. **RLS en Base de Datos**: Vistas seguras para MCP
5. **Validación de Entrada**: Esquemas Zod
6. **Verificación de Propiedad**: Validación antes de UPDATE/DELETE
7. **Separación de Usuarios DB**: Usuario MCP con permisos mínimos
8. **CORS Configurado**: Control de acceso entre dominios

## 🧪 Testing Manual

### 1. Registrar Usuarios de Prueba

**Estudiante:**
```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "nombres":"María",
    "apellidos":"García",
    "correoInstitucional":"maria.garcia@universidad.edu",
    "clave":"test123",
    "rol":"ESTUDIANTE",
    "semestre":"Octavo"
  }'
```

**Tutor:**
```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "nombres":"Carlos",
    "apellidos":"López",
    "correoInstitucional":"carlos.lopez@universidad.edu",
    "clave":"test123",
    "rol":"TUTOR"
  }'
```

### 2. Login y Obtener Token

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "correoInstitucional":"maria.garcia@universidad.edu",
    "clave":"test123"
  }'
```

### 3. Probar RLS

```bash
# Obtener propuestas (con token de estudiante)
curl -X GET http://localhost:3000/api/propuestas \
  -H "Authorization: Bearer <token_estudiante>"
```

## 📝 Estructura de Base de Datos

Ver `schema.prisma` para el esquema completo. Las tablas principales son:

- **usuarios** - Datos de autenticación y perfil
- **estudiantes, tutores, directores, coordinadores, docentes, miembros_comite** - Tablas específicas por rol
- **propuestas** - Propuestas de tesis
- **avances** - Avances semanales
- **prerequisitos** - Prerequisitos del estudiante
- **propuesta_evaluaciones** - Evaluaciones del comité

## 👤 Autor

**Fernando Castillo**

## 📄 Licencia

ISC License

---

**Nota**: Este proyecto implementa Row-Level Security (Semana 11) y Agente MCP (Semana 12) basado en las prácticas vistas en clase, adaptado al sistema de gestión de proyectos de titulación.
