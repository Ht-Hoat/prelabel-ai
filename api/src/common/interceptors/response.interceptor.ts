import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface ApiEnvelope<T> {
  code: number;
  message: string;
  data: T;
}

// Bọc MỌI response thành công về khung { code, message, data } theo API_CONTRACT.md mục 0.
@Injectable()
export class ResponseInterceptor<T>
  implements NestInterceptor<T, ApiEnvelope<T>>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiEnvelope<T>> {
    const res = context.switchToHttp().getResponse();
    return next.handle().pipe(
      map((data) => ({
        code: res.statusCode,
        message: 'OK',
        data: (data ?? null) as T,
      })),
    );
  }
}
