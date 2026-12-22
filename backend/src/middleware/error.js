import { env } from '../config/env.js';

export function notFound(req, res) {
  res.status(404).json({ message: `Route introuvable : ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message || 'Erreur serveur';
  let details = err.details;

  if (err.name === 'CastError') {
    status = 400;
    message = 'Identifiant invalide';
  } else if (err.name === 'ValidationError') {
    status = 400;
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    message = details[0]?.message || 'Données invalides';
  } else if (err.code === 11000) {
    status = 409;
    const field = Object.keys(err.keyValue || {})[0];
    message = field === 'email' ? 'Cet email est déjà utilisé' : `Valeur déjà existante : ${field}`;
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Requête trop volumineuse';
  }

  if (status >= 500) console.error('[error]', err);

  res.status(status).json({
    message: status >= 500 && env.isProd ? 'Erreur serveur' : message,
    ...(details && { details }),
    ...(!env.isProd && status >= 500 && { stack: err.stack }),
  });
}
