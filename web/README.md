# CertPath web (Angular)

See the README one folder up for how to run the whole project.

- `npm start`: dev server on http://localhost:4200, sending `/api` to the Spring Boot API on port 8080 (proxy.conf.json).
- `npm test`: unit tests (Vitest, no browser needed).
- `npm run test:live`: one live check against the running API and MySQL.
- `npm run build`: production build in dist/web.
