/**
 * Servidor Principal - TA-3.2
 * Sistema de Gestión de Proyectos de Titulación con RLS
 */

import Fastify from 'fastify';
import cors from '@fastify/cors';
import authPlugin from './plugin/auth.js';
import authRoutes from './routes/auth.routes.js';
import propuestaRoutes from './routes/propuesta.routes.js';
import avanceRoutes from './routes/avance.routes.js';
import prerequisitoRoutes from './routes/prerequisito.routes.js';

const fastify = Fastify({
    logger: process.env.NODE_ENV !== 'production'
        ? {
            level: 'info',
            transport: {
                target: 'pino-pretty',
                options: {
                    colorize: true,
                    translateTime: 'HH:MM:ss',
                    ignore: 'pid,hostname'
                }
            }
        }
        : {
            level: 'info'
        }
});


// Configurar CORS
await fastify.register(cors, {
    origin: true,
    credentials: true
});

// Registrar plugin de autenticación
await fastify.register(authPlugin);

// Registrar rutas
await fastify.register(authRoutes, { prefix: '/api/auth' });
await fastify.register(propuestaRoutes, { prefix: '/api/propuestas' });
await fastify.register(avanceRoutes, { prefix: '/api/avances' });
await fastify.register(prerequisitoRoutes, { prefix: '/api/prerequisitos' });

// Ruta de salud
fastify.get('/health', async (request, reply) => {
    return {
        status: 'OK',
        timestamp: new Date().toISOString(),
        service: 'TA-3.2 API with RLS',
        version: '1.0.0'
    };
});

// Ruta raíz
fastify.get('/', async (request, reply) => {
    return {
        message: 'TA-3.2: Sistema de Gestión de Proyectos de Titulación',
        features: [
            'Row-Level Security (RLS)',
            'Autenticación JWT',
            'Agente MCP',
            'Multi-rol: ESTUDIANTE, TUTOR, DIRECTOR, COORDINADOR, COMITE, DOCENTE_INTEGRACION'
        ],
        endpoints: {
            health: '/health',
            auth: '/api/auth/*',
            propuestas: '/api/propuestas/*',
            avances: '/api/avances/*',
            prerequisitos: '/api/prerequisitos/*'
        }
    };
});

// Manejo de errores global
fastify.setErrorHandler((error, request, reply) => {
    fastify.log.error(error);

    reply.status(error.statusCode || 500).send({
        error: error.name || 'Internal Server Error',
        message: error.message || 'Ocurrió un error inesperado',
        statusCode: error.statusCode || 500
    });
});

// Iniciar servidor
const start = async () => {
    try {
        const port = process.env.PORT || 3000;
        const host = process.env.HOST || '0.0.0.0';

        await fastify.listen({ port, host });

        console.log('\n========================================');
        console.log('🚀 TA-3.2 Server Started Successfully');
        console.log('========================================');
        console.log(`📡 Server running at: http://localhost:${port}`);
        console.log(`🔒 RLS: Enabled`);
        console.log(`🤖 MCP: Available (run separately with: npm run mcp)`);
        console.log('========================================\n');

    } catch (err) {
        fastify.log.error(err);
        process.exit(1);
    }
};

start();
