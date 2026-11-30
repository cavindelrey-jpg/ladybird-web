// Hand-authored minimal schema types for the shared Supabase project
// (ccumxxysaaphhgdzlagk). Generating this via `supabase gen types
// typescript --project-id ccumxxysaaphhgdzlagk` is preferred once the
// Supabase CLI is authenticated in a dev environment with real network
// access — replace this file with that output when possible. Until
// then, these types are the source of truth for the columns this app
// actually reads/writes; expand a table's Row type before querying a
// column that isn't listed here yet.
//
// supabase-js's generic client requires every table to structurally
// match GenericTable (Row/Insert/Update/Relationships) — omitting even
// Relationships (which nothing here actually uses) silently degrades
// the whole Database generic to `never` on every query builder method,
// so every table below gets all four, even where Insert/Update just
// reuse Row loosely; this app never inserts into most of these tables
// directly anyway (writes go through RPCs per the engagement pattern).
type Table<Row> = { Row: Row; Insert: Partial<Row>; Update: Partial<Row>; Relationships: [] };

export interface Database {
  public: {
    Tables: {
      users: Table<{
        id: string;
        email: string | null;
        name: string | null;
        photo_url: string | null;
        role: 'guest' | 'student' | 'lecturer' | 'department_admin' | 'school_admin' | 'super_admin';
        role_name: string | null;
        institution_id: string | null;
        account_type: 'independent' | 'linked' | 'guest' | null;
        status: 'active' | 'suspended' | string;
        class_level: string | null;
        subject: string | null;
        course_ids: string[] | null;
        is_premium: boolean;
        bio: string | null;
        education_level: string | null;
        xp_balance: number;
        lifetime_xp: number;
        xp_earned_today: number;
        streak_days: number;
        week_activity_dates: string[] | null;
      }>;
      institutions: Table<{
        id: string;
        school_code: string;
        school_name: string;
        suspended: boolean;
        logo_url: string | null;
        primary_color: string | null;
        secondary_color: string | null;
        accent_color: string | null;
        font_family: string | null;
        banner_image: string | null;
        enabled_features: string[] | null;
        tagline: string | null;
        contact_email: string | null;
        website_url: string | null;
        country: string | null;
      }>;
      course_levels: Table<{ name: string; sort_order: number }>;
      courses: Table<{
        id: string;
        level: string;
        category: string;
        topic: string;
        title: string;
        description: string | null;
        body_delta: unknown | null;
        tags: string[] | null;
        difficulty: string | null;
        sort_order: number | null;
        prerequisite_ids: string[] | null;
        cover_image_url: string | null;
        published: boolean;
        creator_id: string | null;
        creator_name: string | null;
        creator_photo_url: string | null;
        enrolled_count: number;
        avg_rating: number | null;
        rating_count: number;
        like_count: number;
        comment_count: number;
        institution_id: string | null;
      }>;
      course_lessons: Table<{
        id: string;
        course_id: string;
        title: string;
        video_url: string | null;
        body_delta: unknown | null;
        duration_seconds: number | null;
        view_count: number;
        sort_order: number | null;
        cover_image_url: string | null;
      }>;
      curriculum_icons: Table<{ key: string; emoji: string | null; image_url: string | null }>;
      academic_content: Table<{
        id: string;
        title: string;
        description: string | null;
        thumbnail_url: string | null;
        file_url: string | null;
        content_type:
          | 'note'
          | 'pastPaper'
          | 'book'
          | 'video'
          | 'assignment'
          | 'presentation'
          | 'researchPaper';
        subject: string | null;
        level: string | null;
        exam_board: string | null;
        year: number | null;
        tags: string[] | null;
        views: number;
        downloads: number;
        institution_id: string | null;
        folder_id: string | null;
      }>;
      library_folders: Table<{
        id: string;
        parent_id: string | null;
        name: string;
        emoji: string | null;
        image_url: string | null;
        sort_order: number | null;
      }>;
      content_saves: Table<{ content_id: string; user_id: string }>;
      content_recent_views: Table<{ content_id: string; user_id: string; viewed_at: string }>;
      content_read_positions: Table<{
        content_id: string;
        user_id: string;
        page: number;
        total_pages: number | null;
      }>;
      course_recent_views: Table<{ course_id: string; user_id: string; viewed_at: string }>;
      course_learners: Table<{ course_id: string; user_id: string }>;
      tests: Table<{
        id: string;
        subject: string;
        category: string;
        topic: string;
        thumbnail_url: string | null;
        title: string;
        description: string | null;
        difficulty: 'easy' | 'medium' | 'hard';
        questions: unknown[];
        created_by: string | null;
        created_by_name: string | null;
        institution_id: string | null;
        published: boolean;
      }>;
      test_attempts: Table<{
        id: string;
        test_id: string;
        user_id: string;
        responses: unknown;
        total_possible_points: number | null;
        status: 'submitted' | 'graded';
        total_xp_awarded: number | null;
        level_multiplier: number | null;
        attempt_multiplier: number | null;
        submitted_at: string;
        graded_at: string | null;
      }>;
      academia_premium_vouchers: Table<{ code: string; status: 'unused' | 'redeemed' | 'revoked' }>;

      // ---- Magazine ----
      magazine_articles: Table<{
        id: string;
        author_id: string;
        title: string;
        description: string | null;
        body_delta: unknown | null;
        category: string;
        tags: string[] | null;
        thumbnail_url: string | null;
        featured: boolean;
        read_count: number;
        comment_count: number;
        like_count: number;
        published: boolean;
        created_at: string;
      }>;
      article_comments: Table<{
        id: string;
        article_id: string;
        author_id: string;
        author_name: string;
        author_photo_url: string | null;
        parent_comment_id: string | null;
        body: string;
        created_at: string;
      }>;
      article_likes: Table<{ article_id: string; user_id: string }>;
      article_bookmarks: Table<{ article_id: string; user_id: string }>;

      // ---- Clubs ----
      clubs: Table<{
        id: string;
        name: string;
        emoji: string;
        description: string | null;
        category: string;
        thumbnail_url: string | null;
        banner_url: string | null;
        member_count: number;
        requires_approval: boolean;
        institution_id: string | null;
      }>;
      club_members: Table<{
        club_id: string;
        user_id: string;
        name: string;
        photo_url: string | null;
        role: 'member' | 'moderator' | 'admin';
        joined_at: string;
      }>;
      club_join_requests: Table<{
        id: string;
        club_id: string;
        club_name: string;
        user_id: string;
        user_name: string;
        user_photo_url: string | null;
        status: 'pending' | 'approved' | 'declined';
        created_at: string;
      }>;
      club_posts: Table<{
        id: string;
        club_id: string;
        author_id: string;
        author_name: string;
        author_photo_url: string | null;
        is_announcement: boolean;
        title: string | null;
        body: string;
        image_url: string | null;
        like_count: number;
        comment_count: number;
        created_at: string;
      }>;
      club_post_likes: Table<{ post_id: string; user_id: string }>;
      club_post_comments: Table<{
        id: string;
        post_id: string;
        author_id: string;
        author_name: string;
        author_photo_url: string | null;
        body: string;
        created_at: string;
      }>;

      // ---- Messaging ----
      friend_requests: Table<{
        id: string;
        from_user_id: string;
        from_user_name: string;
        from_user_photo_url: string | null;
        from_user_role_label: string | null;
        to_user_id: string;
        status: 'pending' | 'accepted' | 'declined';
        created_at: string;
      }>;
      friendships: Table<{ id: string; user_a_id: string; user_b_id: string; created_at: string }>;
      conversations: Table<{
        id: string;
        participant_ids: string[];
        participant_names: Record<string, string>;
        participant_photos: Record<string, string | null>;
        last_message_text: string | null;
        last_message_sender_id: string | null;
        last_message_at: string | null;
        unread_count: Record<string, number>;
      }>;
      direct_messages: Table<{
        id: string;
        conversation_id: string;
        sender_id: string;
        sender_name: string;
        body: string | null;
        image_url: string | null;
        file_url: string | null;
        file_name: string | null;
        deleted: boolean;
        sent_at: string;
        read_by: string[];
      }>;
    };
    Views: Record<string, never>;
    Functions: {
      toggle_course_like: { Args: { p_course_id: string }; Returns: boolean };
      toggle_course_bookmark: { Args: { p_course_id: string }; Returns: boolean };
      rate_course: { Args: { p_course_id: string; p_rating: number }; Returns: void };
      post_course_comment: { Args: { p_course_id: string; p_body: string }; Returns: string };
      mark_course_enrolled: { Args: { p_course_id: string }; Returns: void };
      increment_lesson_view: { Args: { p_lesson_id: string }; Returns: void };
      redeem_academia_premium_voucher: { Args: { p_code: string }; Returns: boolean };

      toggle_article_like: { Args: { article_id: string }; Returns: boolean };
      toggle_article_bookmark: { Args: { article_id: string }; Returns: boolean };
      record_article_read: { Args: { article_id: string; reader_id: string }; Returns: void };
      post_article_comment: {
        Args: {
          article_id: string;
          author_id: string;
          author_name: string;
          author_photo_url: string | null;
          parent_comment_id: string | null;
          body: string;
        };
        Returns: string;
      };

      join_club: { Args: { club_id: string; name: string; photo_url: string | null }; Returns: void };
      leave_club: { Args: { club_id: string }; Returns: void };
      approve_club_join_request: { Args: { request_id: string }; Returns: void };
      toggle_club_post_like: { Args: { post_id: string }; Returns: boolean };
      add_club_post_comment: { Args: { post_id: string; body: string }; Returns: string };

      accept_friend_request: { Args: { request_id: string }; Returns: void };
      send_chat_message_v2: {
        Args: {
          conversation_id: string;
          sender_id: string;
          sender_name: string;
          body: string | null;
          image_url: string | null;
          file_url: string | null;
          file_name: string | null;
          shared_type: string | null;
          shared_id: string | null;
          shared_title: string | null;
          shared_subtitle: string | null;
          shared_thumbnail_url: string | null;
        };
        Returns: string;
      };
      mark_conversation_read: { Args: { conversation_id: string; user_id: string }; Returns: void };
      search_users_public: {
        Args: { query: string };
        Returns: {
          id: string;
          name: string;
          photo_url: string | null;
          role: string;
          role_name: string | null;
          account_type: string | null;
          institution_id: string | null;
        }[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
