import type { PermissionResource } from '$app/common/hooks/permissions/useHasPermission';
import type { Entity } from '$app/common/hooks/useDisableNavigation';

// Retain the proposed lookup/edit contract tests after reverting the core
// implementation. PR HEAD accepts only entity/resource and ignores the extra
// arguments at runtime. This annotation does not adapt or replace that code;
// the tests must expose unsupported behavior as failures.
export type NavigationProbe = (
  entity: Entity,
  resource: PermissionResource | undefined | null,
  id?: string,
  action?: 'view' | 'edit'
) => boolean;
