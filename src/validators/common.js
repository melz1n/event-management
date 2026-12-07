import { z } from 'zod';

const typeNames = { string: 'строка', number: 'число', integer: 'целое число', boolean: 'логическое значение', object: 'объект', array: 'массив' };

z.setErrorMap((issue, ctx) => {
  switch (issue.code) {
    case 'invalid_type':
      if (issue.received === 'undefined') return { message: 'Поле обязательно' };
      return { message: `Ожидается тип: ${typeNames[issue.expected] ?? issue.expected}` };
    case 'too_small':
      return { message: issue.type === 'string' ? `Минимальная длина: ${issue.minimum} симв.` : `Значение не меньше ${issue.minimum}` };
    case 'too_big':
      return { message: issue.type === 'string' ? `Максимальная длина: ${issue.maximum} симв.` : `Значение не больше ${issue.maximum}` };
    case 'invalid_string':
      if (issue.validation === 'email') return { message: 'Некорректный email' };
      if (issue.validation === 'datetime') return { message: 'Ожидается дата и время в формате ISO 8601, например 2026-12-20T10:00:00+05:00' };
      return { message: 'Некорректный формат строки' };
    case 'invalid_enum_value':
      return { message: `Допустимые значения: ${issue.options.join(', ')}` };
    default:
      return { message: ctx.defaultError };
  }
});

export const idParam = z.object({ id: z.coerce.number().int().positive() });
export const eventIdParam = z.object({ eventId: z.coerce.number().int().positive() });

export const dateTime = z.string().datetime({ offset: true }).transform((value) => new Date(value));

export const nonEmpty = (obj) => Object.keys(obj).length > 0;
export const NON_EMPTY_MESSAGE = 'Укажите хотя бы одно поле для изменения';
export const END_AFTER_START = 'Окончание должно быть позже начала';
