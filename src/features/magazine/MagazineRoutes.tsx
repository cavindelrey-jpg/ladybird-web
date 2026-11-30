import { Routes, Route } from 'react-router-dom';
import { MagazineFeedPage } from './MagazineFeedPage';
import { ArticleDetailPage } from './ArticleDetailPage';

export function MagazineRoutes() {
  return (
    <Routes>
      <Route index element={<MagazineFeedPage />} />
      <Route path=":articleId" element={<ArticleDetailPage />} />
    </Routes>
  );
}
