-- =============================================================================
-- TA-3.2: Row-Level Security Setup
-- Sistema de Gestión de Proyectos de Titulación
-- =============================================================================
-- Este script configura RLS mediante vistas seguras para el Agente MCP

USE proyecto_titulacion;

-- =============================================================================
-- 1. FUNCIONES AUXILIARES PARA RLS
-- =============================================================================
-- Estas funciones leen variables de sesión que establecen la identidad del usuario

DELIMITER //

CREATE FUNCTION IF NOT EXISTS get_current_app_user_id() 
RETURNS INT 
DETERMINISTIC
NO SQL
BEGIN
    RETURN @app_current_user_id;
END //

CREATE FUNCTION IF NOT EXISTS get_current_app_user_role() 
RETURNS VARCHAR(50) 
DETERMINISTIC
NO SQL
BEGIN
    RETURN @app_current_user_role;
END //

DELIMITER ;

-- =============================================================================
-- 2. VISTAS SEGURAS CON RLS
-- =============================================================================
-- Estas vistas filtran datos basándose en la identidad del usuario actual

-- Vista segura de propuestas (solo estudiantes ven sus propias propuestas)
CREATE OR REPLACE VIEW propuestas_secure AS
SELECT p.* 
FROM propuestas p
INNER JOIN estudiantes e ON p.estudiante_id = e.id
WHERE e.usuario_id = get_current_app_user_id();

-- Vista segura de avances (estudiantes ven sus avances)
CREATE OR REPLACE VIEW avances_secure AS
SELECT a.* 
FROM avances a
INNER JOIN propuestas p ON a.propuesta_id = p.id
INNER JOIN estudiantes e ON p.estudiante_id = e.id
WHERE e.usuario_id = get_current_app_user_id();

-- Vista segura de prerequisitos
CREATE OR REPLACE VIEW prerequisitos_secure AS
SELECT pr.* 
FROM prerequisitos pr
INNER JOIN estudiantes e ON pr.estudiante_id = e.id
WHERE e.usuario_id = get_current_app_user_id();

-- Vista segura de evaluaciones (para miembros del comité)
CREATE OR REPLACE VIEW evaluaciones_secure AS
SELECT pe.* 
FROM propuesta_evaluaciones pe
INNER JOIN miembros_comite mc ON pe.miembro_comite_id = mc.id
WHERE mc.usuario_id = get_current_app_user_id();

-- Vista con información completa de propuestas (para MCP Agent)
CREATE OR REPLACE VIEW propuestas_completas_secure AS
SELECT 
    p.id,
    p.titulo,
    p.objetivos,
    p.problematica,
    p.area_investigacion,
    p.alcance,
    p.estado,
    p.fecha_publicacion,
    u.nombres,
    u.apellidos,
    u.correo_institucional,
    e.semestre,
    COUNT(DISTINCT a.id) as total_avances,
    COUNT(DISTINCT pe.id) as total_evaluaciones
FROM propuestas p
INNER JOIN estudiantes e ON p.estudiante_id = e.id
INNER JOIN usuarios u ON e.usuario_id = u.id
LEFT JOIN avances a ON p.id = a.propuesta_id
LEFT JOIN propuesta_evaluaciones pe ON p.id = pe.propuesta_id
WHERE e.usuario_id = get_current_app_user_id()
GROUP BY p.id, p.titulo, p.objetivos, p.problematica, p.area_investigacion, 
         p.alcance, p.estado, p.fecha_publicacion, u.nombres, u.apellidos, 
         u.correo_institucional, e.semestre;

-- Vista de avances con información del tutor y docente
CREATE OR REPLACE VIEW avances_completos_secure AS
SELECT 
    a.id,
    a.semana,
    a.contenido,
    a.archivo_url,
    a.fecha_entrega,
    a.estado,
    a.calificacion,
    a.comentarios,
    p.titulo as propuesta_titulo,
    t_user.nombres as tutor_nombres,
    t_user.apellidos as tutor_apellidos,
    d_user.nombres as docente_nombres,
    d_user.apellidos as docente_apellidos
FROM avances a
INNER JOIN propuestas p ON a.propuesta_id = p.id
INNER JOIN estudiantes e ON p.estudiante_id = e.id
LEFT JOIN tutores t ON a.tutor_id = t.id
LEFT JOIN usuarios t_user ON t.usuario_id = t_user.id
LEFT JOIN docentes d ON a.docente_id = d.id
LEFT JOIN usuarios d_user ON d.usuario_id = d_user.id
WHERE e.usuario_id = get_current_app_user_id();

-- =============================================================================
-- 3. USUARIO MCP CON PERMISOS MÍNIMOS
-- =============================================================================
-- Crear usuario específico para el Agente MCP
-- Este usuario SOLO puede hacer SELECT en las vistas seguras

CREATE USER IF NOT EXISTS 'mcp_agent'@'%' IDENTIFIED BY 'Agent_Secret_Pass_123!';

-- Revocar todos los permisos previos (por si existe)
REVOKE ALL PRIVILEGES ON proyecto_titulacion.* FROM 'mcp_agent'@'%';

-- Permisos estrictos: Solo SELECT en vistas seguras
GRANT SELECT ON proyecto_titulacion.propuestas_secure TO 'mcp_agent'@'%';
GRANT SELECT ON proyecto_titulacion.avances_secure TO 'mcp_agent'@'%';
GRANT SELECT ON proyecto_titulacion.prerequisitos_secure TO 'mcp_agent'@'%';
GRANT SELECT ON proyecto_titulacion.evaluaciones_secure TO 'mcp_agent'@'%';
GRANT SELECT ON proyecto_titulacion.propuestas_completas_secure TO 'mcp_agent'@'%';
GRANT SELECT ON proyecto_titulacion.avances_completos_secure TO 'mcp_agent'@'%';

-- Permitir usar las funciones auxiliares
GRANT EXECUTE ON FUNCTION proyecto_titulacion.get_current_app_user_id TO 'mcp_agent'@'%';
GRANT EXECUTE ON FUNCTION proyecto_titulacion.get_current_app_user_role TO 'mcp_agent'@'%';

FLUSH PRIVILEGES;

-- =============================================================================
-- 4. VERIFICACIÓN
-- =============================================================================
-- Comandos para verificar que todo funciona correctamente

-- Verificar que las vistas se crearon
SELECT TABLE_NAME 
FROM information_schema.VIEWS 
WHERE TABLE_SCHEMA = 'proyecto_titulacion';

-- Verificar permisos del usuario MCP
SHOW GRANTS FOR 'mcp_agent'@'%';

-- =============================================================================
-- 5. PRUEBA DE RLS
-- =============================================================================
-- Ejemplo de uso: establecer identidad antes de consultar

-- SET @app_current_user_id = 1;  -- ID del usuario en la tabla usuarios
-- SET @app_current_user_role = 'ESTUDIANTE';
-- SELECT * FROM propuestas_secure;  -- Solo verá propuestas de este usuario
