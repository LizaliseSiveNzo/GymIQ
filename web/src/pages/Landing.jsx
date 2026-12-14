import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import HomePage from './HomePage.jsx';

export default function Landing() {
  const { session } = useAuth();
  return session ? <Navigate to="/workout" replace /> : <HomePage />;
}
