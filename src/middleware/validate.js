import { ApiError } from '../utils/ApiError.js';

export const validate = (schemas) => (req, _res, next) => {
  const details = [];
  req.valid = {};

  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (result.success) {
      req.valid[part] = result.data;
    } else {
      for (const issue of result.error.issues) {
        details.push({ in: part, field: issue.path.join('.'), message: issue.message });
      }
    }
  }

  if (details.length > 0) {
    return next(ApiError.badRequest('Ошибка валидации входных данных', details));
  }
  next();
};
