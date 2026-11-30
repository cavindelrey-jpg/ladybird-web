import { Routes, Route } from 'react-router-dom';
import { FolderBrowsePage } from './FolderBrowsePage';
import { ContentDetailPage } from './ContentDetailPage';

export function LibraryRoutes() {
  return (
    <Routes>
      <Route index element={<FolderBrowsePage />} />
      <Route path="folder/:folderId" element={<FolderBrowsePage />} />
      <Route path="content/:contentId" element={<ContentDetailPage />} />
    </Routes>
  );
}
