import { useDisableNavigation } from '$app/common/hooks/useDisableNavigation';
import { DynamicLink } from '$app/components/DynamicLink';
import type { NavigationProbe } from '$tests/helpers/cta-navigation';
import { entities, resource } from './model';

// Exercise the shared production resolver with complete, missing and denied
// context, including a second occurrence to verify React Query deduplication.
export function PermissionMatrix() {
  const disabled: NavigationProbe = useDisableNavigation();
  return (
    <div>
      {entities.map((entity) => {
        const target = resource(entity);
        return (
          <section key={entity} data-testid={entity}>
            {['full', 'lookup', 'duplicate', 'missing-id'].map((context) => (
              <div key={context} data-testid={context}>
                <DynamicLink
                  to={`/${entity}s/${target.id}/edit`}
                  renderSpan={disabled(
                    entity,
                    context === 'full' ? target : null,
                    context === 'missing-id' ? undefined : target.id
                  )}
                >
                  Open
                </DynamicLink>
                <DynamicLink
                  to={`/${entity}s/${target.id}/edit`}
                  renderSpan={disabled(
                    entity,
                    context === 'full' ? target : null,
                    context === 'missing-id' ? undefined : target.id,
                    'edit'
                  )}
                >
                  Edit
                </DynamicLink>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
