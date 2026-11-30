import { useAsync } from './useAsync';
import { listCategories, listArticles, getArticle, listComments } from '../api/magazine';

export function useMagazineCategories() {
  return useAsync(listCategories, []);
}

export function useArticles(category: string | null) {
  return useAsync(() => listArticles(category), [category]);
}

export function useArticle(id: string) {
  return useAsync(() => getArticle(id), [id]);
}

export function useArticleComments(articleId: string) {
  return useAsync(() => listComments(articleId), [articleId]);
}
