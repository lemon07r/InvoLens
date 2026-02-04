import { Hono } from 'hono';
import { getOpenApiSpec } from '../openapi/spec';

const docs = new Hono();

const swaggerUI = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>InvoLens API Documentation</title>
  <link rel="stylesheet" type="text/css" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css">
  <style>
    body { margin: 0; padding: 0; }
    .swagger-ui .topbar { display: none; }
    .swagger-ui .info .title { font-size: 2rem; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = function() {
      SwaggerUIBundle({
        url: '/api/docs/openapi.json',
        dom_id: '#swagger-ui',
        presets: [
          SwaggerUIBundle.presets.apis,
          SwaggerUIBundle.SwaggerUIStandalonePreset
        ],
        layout: "BaseLayout",
        deepLinking: true,
        showExtensions: true,
        showCommonExtensions: true,
        requestInterceptor: (req) => {
          req.credentials = 'include';
          return req;
        }
      });
    };
  </script>
</body>
</html>
`;

docs.get('/', (c) => {
  return c.html(swaggerUI);
});

docs.get('/openapi.json', (c) => {
  return c.json(getOpenApiSpec());
});

docs.get('/openapi.yaml', async (c) => {
  const spec = getOpenApiSpec();
  
  function toYaml(obj: unknown, indent = 0): string {
    const spaces = '  '.repeat(indent);
    
    if (obj === null || obj === undefined) {
      return 'null';
    }
    
    if (typeof obj === 'boolean' || typeof obj === 'number') {
      return String(obj);
    }
    
    if (typeof obj === 'string') {
      if (obj.includes('\n') || obj.includes(':') || obj.includes('#') || obj.match(/^[\[\]{}]/) || obj.startsWith(' ')) {
        return `"${obj.replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
      }
      return obj;
    }
    
    if (Array.isArray(obj)) {
      if (obj.length === 0) return '[]';
      return '\n' + obj.map(item => {
        const itemYaml = toYaml(item, indent + 1);
        if (typeof item === 'object' && item !== null) {
          return `${spaces}- ${itemYaml.trimStart()}`;
        }
        return `${spaces}- ${itemYaml}`;
      }).join('\n');
    }
    
    if (typeof obj === 'object') {
      const entries = Object.entries(obj);
      if (entries.length === 0) return '{}';
      
      const result = entries.map(([key, value]) => {
        const valueYaml = toYaml(value, indent + 1);
        if (typeof value === 'object' && value !== null && !Array.isArray(value) && Object.keys(value).length > 0) {
          return `${spaces}${key}:\n${valueYaml}`;
        } else if (Array.isArray(value) && value.length > 0) {
          return `${spaces}${key}:${valueYaml}`;
        }
        return `${spaces}${key}: ${valueYaml}`;
      }).join('\n');
      
      return indent === 0 ? result : result;
    }
    
    return String(obj);
  }
  
  const yaml = toYaml(spec);
  
  c.header('Content-Type', 'text/yaml');
  return c.body(yaml);
});

export default docs;