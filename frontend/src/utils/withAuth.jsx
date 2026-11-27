import { Navigate } from 'react-router-dom';
import { createElement } from 'react';
import { getToken } from './authStorage';

const withAuth = (WrappedComponent) => {
  function ProtectedComponent(props) {
    return getToken() ? createElement(WrappedComponent, props) : <Navigate to="/auth" replace />;
  }
  return ProtectedComponent;
};
export default withAuth;
