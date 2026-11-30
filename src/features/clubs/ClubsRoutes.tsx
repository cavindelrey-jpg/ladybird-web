import { Routes, Route } from 'react-router-dom';
import { ClubsListPage } from './ClubsListPage';
import { ClubDetailPage } from './ClubDetailPage';

export function ClubsRoutes() {
  return (
    <Routes>
      <Route index element={<ClubsListPage />} />
      <Route path=":clubId" element={<ClubDetailPage />} />
    </Routes>
  );
}
