import { Routes, Route } from 'react-router-dom';
import { ConversationsListPage } from './ConversationsListPage';
import { ConversationThreadPage } from './ConversationThreadPage';

export function MessagingRoutes() {
  return (
    <Routes>
      <Route index element={<ConversationsListPage />} />
      <Route path=":conversationId" element={<ConversationThreadPage />} />
    </Routes>
  );
}
