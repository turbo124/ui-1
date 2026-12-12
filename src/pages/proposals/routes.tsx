import { lazy } from 'react';
import { Navigate, Route } from 'react-router-dom';
import { ModuleBitmask } from '$app/common/enums/module-bitmask';
import { Guard } from '$app/common/guards/Guard';
import { enabled } from '$app/common/guards/guards/enabled';
import { permission } from '$app/common/guards/guards/permission';

const Create = lazy(() => import('./create/Create'));

export const proposalRoutes = (
  <Route path="/proposals">
    <Route index element={<Navigate to="create" replace />} />
    <Route
      path="create"
      element={
        <Guard
          guards={[enabled(ModuleBitmask.Quotes), permission('create_quote')]}
          component={<Create />}
        />
      }
    />
  </Route>
);
