import { EnvironmentInjector, inject, runInInjectionContext } from '@angular/core';
import { CanActivateFn } from '@angular/router';
import { firstValueFrom, isObservable } from 'rxjs';

export function lazyGuard(load: () => Promise<CanActivateFn>): CanActivateFn {
  return (route, state) => {
    const injector = inject(EnvironmentInjector);
    return load().then((guard) => {
      const result = runInInjectionContext(injector, () => guard(route, state));
      return isObservable(result) ? firstValueFrom(result) : result;
    });
  };
}

export function orderedGuards(guards: CanActivateFn[]): CanActivateFn {
  return (route, state) => {
    const injector = inject(EnvironmentInjector);
    return (async () => {
      for (const guard of guards) {
        const result = runInInjectionContext(injector, () => guard(route, state));
        const value = isObservable(result) ? await firstValueFrom(result) : await result;
        if (value !== true) {
          return value;
        }
      }
      return true;
    })();
  };
}
