-- ============================================================================
-- GBP Application - Full Production MySQL Database Schema & Initial Data
-- Target Database: coachtim_lara757 (MySQL 8.0+ / MariaDB 10.3+)
-- Compatible with: cPanel phpMyAdmin, MySQL CLI, and Laravel DB::unprepared()
-- ============================================================================

SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';
SET NAMES utf8mb4;

-- ----------------------------------------------------------------------------
-- 1. Table: users
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `role` VARCHAR(255) NOT NULL DEFAULT 'member',
  `phone` VARCHAR(255) NULL,
  `assigned_wing` VARCHAR(255) NULL,
  `status` VARCHAR(255) NOT NULL DEFAULT 'active',
  `email_verified_at` TIMESTAMP NULL DEFAULT NULL,
  `password` VARCHAR(255) NOT NULL,
  `remember_token` VARCHAR(100) NULL DEFAULT NULL,
  `last_login_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NULL DEFAULT NULL,
  UNIQUE KEY `users_email_unique` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Table: password_reset_tokens
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `password_reset_tokens` (
  `email` VARCHAR(255) NOT NULL PRIMARY KEY,
  `token` VARCHAR(255) NOT NULL,
  `created_at` TIMESTAMP NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. Table: sessions
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `sessions` (
  `id` VARCHAR(255) NOT NULL PRIMARY KEY,
  `user_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `ip_address` VARCHAR(45) NULL DEFAULT NULL,
  `user_agent` TEXT NULL DEFAULT NULL,
  `payload` LONGTEXT NOT NULL,
  `last_activity` INT NOT NULL,
  INDEX `sessions_user_id_index` (`user_id`),
  INDEX `sessions_last_activity_index` (`last_activity`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Table: cache
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `cache` (
  `key` VARCHAR(255) NOT NULL PRIMARY KEY,
  `value` MEDIUMTEXT NOT NULL,
  `expiration` BIGINT NOT NULL,
  INDEX `cache_expiration_index` (`expiration`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Table: cache_locks
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `cache_locks` (
  `key` VARCHAR(255) NOT NULL PRIMARY KEY,
  `owner` VARCHAR(255) NOT NULL,
  `expiration` BIGINT NOT NULL,
  INDEX `cache_locks_expiration_index` (`expiration`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. Table: jobs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `jobs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `queue` VARCHAR(255) NOT NULL,
  `payload` LONGTEXT NOT NULL,
  `attempts` SMALLINT UNSIGNED NOT NULL,
  `reserved_at` INT UNSIGNED NULL DEFAULT NULL,
  `available_at` INT UNSIGNED NOT NULL,
  `created_at` INT UNSIGNED NOT NULL,
  INDEX `jobs_queue_index` (`queue`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. Table: job_batches
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `job_batches` (
  `id` VARCHAR(255) NOT NULL PRIMARY KEY,
  `name` VARCHAR(255) NOT NULL,
  `total_jobs` INT NOT NULL,
  `pending_jobs` INT NOT NULL,
  `failed_jobs` INT NOT NULL,
  `failed_job_ids` LONGTEXT NOT NULL,
  `options` MEDIUMTEXT NULL DEFAULT NULL,
  `cancelled_at` INT NULL DEFAULT NULL,
  `created_at` INT NOT NULL,
  `finished_at` INT NULL DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. Table: failed_jobs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `failed_jobs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `uuid` VARCHAR(255) NOT NULL,
  `connection` VARCHAR(255) NOT NULL,
  `queue` VARCHAR(255) NOT NULL,
  `payload` LONGTEXT NOT NULL,
  `exception` LONGTEXT NOT NULL,
  `failed_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `failed_jobs_uuid_unique` (`uuid`),
  INDEX `failed_jobs_connection_queue_failed_at_index` (`connection`, `queue`, `failed_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. Table: facebook_pages
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `facebook_pages` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `user_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `page_id` VARCHAR(64) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `category` VARCHAR(100) NULL DEFAULT NULL,
  `access_token` TEXT NOT NULL,
  `avatar_url` TEXT NULL DEFAULT NULL,
  `cover_url` TEXT NULL DEFAULT NULL,
  `followers_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `likes_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `phone` VARCHAR(50) NULL DEFAULT NULL,
  `email` VARCHAR(100) NULL DEFAULT NULL,
  `website` TEXT NULL DEFAULT NULL,
  `about` TEXT NULL DEFAULT NULL,
  `hours_json` JSON NULL DEFAULT NULL,
  `auto_reply_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `auto_reply_rules` JSON NULL DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `metadata` JSON NULL DEFAULT NULL,
  `created_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NULL DEFAULT NULL,
  UNIQUE KEY `facebook_pages_page_id_unique` (`page_id`),
  INDEX `facebook_pages_user_id_index` (`user_id`),
  CONSTRAINT `facebook_pages_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. Table: chat_widgets
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `chat_widgets` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `uuid` VARCHAR(36) NOT NULL,
  `name` VARCHAR(255) NOT NULL DEFAULT 'Main Website Widget',
  `brand_color` VARCHAR(30) NOT NULL DEFAULT '#4f46e5',
  `title` VARCHAR(255) NOT NULL DEFAULT 'Customer Support',
  `subtitle` VARCHAR(255) NOT NULL DEFAULT 'We typically reply in under 5 minutes',
  `bot_name` VARCHAR(255) NOT NULL DEFAULT 'Support AI Assistant',
  `avatar_url` VARCHAR(255) NULL DEFAULT NULL,
  `launcher_icon` VARCHAR(30) NOT NULL DEFAULT 'chat',
  `position` VARCHAR(30) NOT NULL DEFAULT 'bottom-right',
  `pre_chat_form_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `pre_chat_fields` JSON NULL DEFAULT NULL,
  `sound_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `offline_mode_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `offline_message` TEXT NULL DEFAULT NULL,
  `business_hours` JSON NULL DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NULL DEFAULT NULL,
  UNIQUE KEY `chat_widgets_uuid_unique` (`uuid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 11. Table: chat_conversations
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `chat_conversations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `uuid` VARCHAR(36) NOT NULL,
  `widget_id` BIGINT UNSIGNED NOT NULL,
  `visitor_token` VARCHAR(64) NOT NULL,
  `visitor_name` VARCHAR(255) NULL DEFAULT NULL,
  `visitor_email` VARCHAR(255) NULL DEFAULT NULL,
  `visitor_phone` VARCHAR(255) NULL DEFAULT NULL,
  `visitor_ip` VARCHAR(45) NULL DEFAULT NULL,
  `visitor_city` VARCHAR(255) NULL DEFAULT NULL,
  `visitor_page_url` TEXT NULL DEFAULT NULL,
  `visitor_referrer` TEXT NULL DEFAULT NULL,
  `visitor_user_agent` TEXT NULL DEFAULT NULL,
  `assigned_to_user_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `status` VARCHAR(30) NOT NULL DEFAULT 'bot',
  `priority` VARCHAR(20) NOT NULL DEFAULT 'normal',
  `current_flow_node_id` VARCHAR(255) NULL DEFAULT NULL,
  `collected_data` JSON NULL DEFAULT NULL,
  `csat_rating` TINYINT UNSIGNED NULL DEFAULT NULL,
  `csat_feedback` TEXT NULL DEFAULT NULL,
  `last_message_at` TIMESTAMP NULL DEFAULT NULL,
  `resolved_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NULL DEFAULT NULL,
  UNIQUE KEY `chat_conversations_uuid_unique` (`uuid`),
  INDEX `chat_conversations_visitor_token_index` (`visitor_token`),
  INDEX `chat_conversations_widget_id_status_index` (`widget_id`, `status`),
  INDEX `chat_conversations_assigned_to_user_id_status_index` (`assigned_to_user_id`, `status`),
  CONSTRAINT `chat_conversations_widget_id_foreign` FOREIGN KEY (`widget_id`) REFERENCES `chat_widgets` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chat_conversations_assigned_to_user_id_foreign` FOREIGN KEY (`assigned_to_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 12. Table: chat_messages
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `chat_messages` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `uuid` VARCHAR(36) NOT NULL,
  `conversation_id` BIGINT UNSIGNED NOT NULL,
  `sender_type` VARCHAR(20) NOT NULL,
  `sender_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `sender_name` VARCHAR(255) NOT NULL DEFAULT 'Visitor',
  `message_type` VARCHAR(30) NOT NULL DEFAULT 'text',
  `content` TEXT NULL DEFAULT NULL,
  `metadata` JSON NULL DEFAULT NULL,
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `read_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NULL DEFAULT NULL,
  UNIQUE KEY `chat_messages_uuid_unique` (`uuid`),
  INDEX `chat_messages_conversation_id_created_at_index` (`conversation_id`, `created_at`),
  CONSTRAINT `chat_messages_conversation_id_foreign` FOREIGN KEY (`conversation_id`) REFERENCES `chat_conversations` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 13. Table: chatbot_flows
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `chatbot_flows` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `widget_id` BIGINT UNSIGNED NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `description` TEXT NULL DEFAULT NULL,
  `trigger_type` VARCHAR(40) NOT NULL DEFAULT 'chat_opened',
  `trigger_keywords` TEXT NULL DEFAULT NULL,
  `canvas_data` JSON NULL DEFAULT NULL,
  `compiled_flow` JSON NULL DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `version` INT UNSIGNED NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NULL DEFAULT NULL,
  INDEX `chatbot_flows_widget_id_is_active_index` (`widget_id`, `is_active`),
  CONSTRAINT `chatbot_flows_widget_id_foreign` FOREIGN KEY (`widget_id`) REFERENCES `chat_widgets` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 14. Table: chat_canned_responses
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `chat_canned_responses` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `shortcut` VARCHAR(50) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `content` TEXT NOT NULL,
  `category` VARCHAR(50) NOT NULL DEFAULT 'General',
  `created_by_user_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `created_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NULL DEFAULT NULL,
  UNIQUE KEY `chat_canned_responses_shortcut_unique` (`shortcut`),
  INDEX `chat_canned_responses_created_by_user_id_index` (`created_by_user_id`),
  CONSTRAINT `chat_canned_responses_created_by_user_id_foreign` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 15. Table: gbp_system_data
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `gbp_system_data` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `key` VARCHAR(255) NOT NULL,
  `value` LONGTEXT NULL DEFAULT NULL,
  `created_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NULL DEFAULT NULL,
  UNIQUE KEY `gbp_system_data_key_unique` (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 16. Table: review_reports
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `review_reports` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `report_date` DATE NOT NULL,
  `user_email` VARCHAR(255) NOT NULL DEFAULT 'default',
  `total_profiles` INT NOT NULL DEFAULT 0,
  `total_reviews` INT NOT NULL DEFAULT 0,
  `total_today_new` INT NOT NULL DEFAULT 0,
  `total_pending` INT NOT NULL DEFAULT 0,
  `average_rating` DECIMAL(3, 1) NOT NULL DEFAULT 5.0,
  `overall_stats` JSON NULL DEFAULT NULL,
  `created_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NULL DEFAULT NULL,
  INDEX `review_reports_report_date_index` (`report_date`),
  INDEX `review_reports_user_email_index` (`user_email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 17. Table: review_report_items
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `review_report_items` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `report_id` BIGINT UNSIGNED NULL DEFAULT NULL,
  `report_date` DATE NOT NULL,
  `location_name` VARCHAR(255) NOT NULL,
  `v4_name` VARCHAR(255) NULL DEFAULT NULL,
  `title` VARCHAR(255) NOT NULL,
  `address` TEXT NULL DEFAULT NULL,
  `store_code` VARCHAR(255) NULL DEFAULT NULL,
  `total_reviews` INT NOT NULL DEFAULT 0,
  `before_today_reviews` INT NOT NULL DEFAULT 0,
  `today_new_reviews` INT NOT NULL DEFAULT 0,
  `difference` INT NOT NULL DEFAULT 0,
  `average_rating` DECIMAL(3, 1) NOT NULL DEFAULT 5.0,
  `replied_count` INT NOT NULL DEFAULT 0,
  `pending_count` INT NOT NULL DEFAULT 0,
  `assigned_staff` VARCHAR(255) NULL DEFAULT NULL,
  `assigned_staff_bracket` VARCHAR(255) NULL DEFAULT NULL,
  `assigned_staff_phone` VARCHAR(255) NULL DEFAULT NULL,
  `review_link` TEXT NULL DEFAULT NULL,
  `raw_data` JSON NULL DEFAULT NULL,
  `created_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NULL DEFAULT NULL,
  INDEX `review_report_items_report_id_index` (`report_id`),
  INDEX `review_report_items_report_date_index` (`report_date`),
  INDEX `review_report_items_location_name_index` (`location_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 18. Table: review_snapshots
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `review_snapshots` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `snapshot_date` DATE NOT NULL,
  `location_name` VARCHAR(255) NOT NULL,
  `location_id` VARCHAR(255) NULL DEFAULT NULL,
  `title` VARCHAR(255) NULL DEFAULT NULL,
  `total_count` INT NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NULL DEFAULT NULL,
  INDEX `review_snapshots_snapshot_date_index` (`snapshot_date`),
  INDEX `review_snapshots_location_name_index` (`location_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 19. Table: google_reviews
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `google_reviews` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `review_id` VARCHAR(255) NOT NULL,
  `location_name` VARCHAR(255) NOT NULL,
  `v4_name` VARCHAR(255) NULL DEFAULT NULL,
  `reviewer_name` VARCHAR(255) NOT NULL,
  `reviewer_photo_url` TEXT NULL DEFAULT NULL,
  `star_rating` VARCHAR(20) NOT NULL DEFAULT 'FIVE',
  `star_number` TINYINT UNSIGNED NOT NULL DEFAULT 5,
  `comment` TEXT NULL DEFAULT NULL,
  `create_time` DATETIME NULL DEFAULT NULL,
  `update_time` DATETIME NULL DEFAULT NULL,
  `reply_comment` TEXT NULL DEFAULT NULL,
  `reply_time` DATETIME NULL DEFAULT NULL,
  `created_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP NULL DEFAULT NULL,
  UNIQUE KEY `google_reviews_review_id_unique` (`review_id`),
  INDEX `google_reviews_location_name_index` (`location_name`),
  INDEX `google_reviews_create_time_index` (`create_time`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 20. Table: migrations
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `migrations` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `migration` VARCHAR(255) NOT NULL,
  `batch` INT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- SEED INITIAL SYSTEM DATA (USING INSERT IGNORE TO PREVENT DUPLICATES)
-- ============================================================================

-- Record migrations in tracking table
INSERT IGNORE INTO `migrations` (`id`, `migration`, `batch`) VALUES
(1, '0001_01_01_000000_create_users_table', 1),
(2, '0001_01_01_000001_create_cache_table', 1),
(3, '0001_01_01_000002_create_jobs_table', 1),
(4, '2026_10_12_113615_add_role_and_status_to_users_table', 1),
(5, '2026_10_20_045007_create_facebook_pages_table', 1),
(6, '2026_10_20_090754_create_chat_support_tables', 1),
(7, '2026_11_02_044941_create_gbp_storage_and_reports_tables', 1),
(8, '2026_11_02_050042_add_phone_to_users_table', 1),
(9, '2026_11_02_061423_add_assigned_wing_to_users_table', 1);

-- Default Super Admin User (admin@princeeduhub.com / Admin@123456)
INSERT IGNORE INTO `users` (`id`, `name`, `email`, `role`, `status`, `password`, `created_at`, `updated_at`) VALUES
(1, 'Super Admin', 'admin@princeeduhub.com', 'admin', 'active', '$2y$12$K196gMvA28Z30o862P9vEuK6gM5bC2.zH.Gf9h4Xb7eT1qF3WpEam', NOW(), NOW());

-- Default Chat Widget
INSERT IGNORE INTO `chat_widgets` (`id`, `uuid`, `name`, `brand_color`, `title`, `subtitle`, `bot_name`, `launcher_icon`, `position`, `pre_chat_form_enabled`, `pre_chat_fields`, `sound_enabled`, `offline_mode_enabled`, `offline_message`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 'a845ca04-2e3d-489f-bae2-c3409d763e6b', 'Main Website Chat Widget', '#4f46e5', 'Live Support & Helpdesk', 'Ask us anything! We typically reply instantly.', 'AI Assistant', 'chat', 'bottom-right', 0, '{"name":{"enabled":true,"required":true,"label":"Your Name"},"email":{"enabled":true,"required":true,"label":"Email Address"},"phone":{"enabled":false,"required":false,"label":"Phone Number"}}', 1, 1, 'We are currently away! Leave a message with your email and our team will get back to you shortly.', 1, NOW(), NOW());

-- Default Starter Flow for Chatbot
INSERT IGNORE INTO `chatbot_flows` (`id`, `widget_id`, `name`, `description`, `trigger_type`, `canvas_data`, `compiled_flow`, `is_active`, `version`, `created_at`, `updated_at`) VALUES
(1, 1, 'Default Starter Flow', 'Default welcoming flowchart with interactive branch buttons and lead capture', 'chat_opened', 
'{"nodes":[{"id":"trigger_start","type":"trigger","position":{"x":80,"y":180},"data":{"label":"Start Trigger","triggerType":"chat_opened","description":"Fires automatically when a visitor opens the chat widget"}},{"id":"node_welcome","type":"message","position":{"x":380,"y":180},"data":{"label":"Welcome Greeting","message":"Hi there! Welcome to our website. How can we help you achieve your goals today?"}},{"id":"node_options","type":"buttons","position":{"x":700,"y":180},"data":{"label":"Main Menu Choices","prompt":"Please choose one of the options below:","buttons":[{"id":"btn_services","text":"Explore Services","targetNodeId":"node_services"},{"id":"btn_support","text":"FAQ & Help","targetNodeId":"node_ai_faq"},{"id":"btn_agent","text":"Speak to Team Member","targetNodeId":"node_handoff"}]}},{"id":"node_services","type":"message","position":{"x":1050,"y":60},"data":{"label":"Services Info","message":"We offer premium Business Coaching, Growth Marketing, and Profile Optimization tailored for your brand!"}},{"id":"node_lead_form","type":"input","position":{"x":1380,"y":60},"data":{"label":"Lead Capture","inputType":"phone","variableName":"visitor_phone","prompt":"Leave your contact number or email so our director can send you the full brochure & free consultation details:"}},{"id":"node_lead_thanks","type":"message","position":{"x":1700,"y":60},"data":{"label":"Lead Confirmation","message":"Thank you! We have received your details. Our senior consultant will call you shortly."}},{"id":"node_ai_faq","type":"gemini_ai","position":{"x":1050,"y":260},"data":{"label":"AI Knowledge Bot","fallbackText":"I am here to answer your questions. Feel free to ask anything about our courses, timings, and fees!","model":"gemini-1.5-flash"}},{"id":"node_handoff","type":"handoff","position":{"x":1050,"y":460},"data":{"label":"Transfer to Human","department":"Admissions & Support","message":"Connecting you to our next available agent. Please stay online..."}},{"id":"node_end","type":"end","position":{"x":2020,"y":60},"data":{"label":"Conversation End","csatEnabled":true,"closingMessage":"Thank you for chatting with us! Have a wonderful day ahead."}}],"edges":[{"id":"e1","source":"trigger_start","target":"node_welcome"},{"id":"e2","source":"node_welcome","target":"node_options"},{"id":"e3","source":"node_options","sourceHandle":"btn_services","target":"node_services"},{"id":"e4","source":"node_services","target":"node_lead_form"},{"id":"e5","source":"node_lead_form","target":"node_lead_thanks"},{"id":"e6","source":"node_lead_thanks","target":"node_end"},{"id":"e7","source":"node_options","sourceHandle":"btn_support","target":"node_ai_faq"},{"id":"e8","source":"node_options","sourceHandle":"btn_agent","target":"node_handoff"}]}',
'{"startNodeId":"trigger_start","nodes":{"trigger_start":{"id":"trigger_start","type":"trigger","data":{"label":"Start Trigger","triggerType":"chat_opened"}},"node_welcome":{"id":"node_welcome","type":"message","data":{"label":"Welcome Greeting","message":"Hi there! Welcome to our website. How can we help you achieve your goals today?"}},"node_options":{"id":"node_options","type":"buttons","data":{"label":"Main Menu Choices","prompt":"Please choose one of the options below:","buttons":[{"id":"btn_services","text":"Explore Services","targetNodeId":"node_services"},{"id":"btn_support","text":"FAQ & Help","targetNodeId":"node_ai_faq"},{"id":"btn_agent","text":"Speak to Team Member","targetNodeId":"node_handoff"}]}},"node_services":{"id":"node_services","type":"message","data":{"label":"Services Info","message":"We offer premium Business Coaching, Growth Marketing, and Profile Optimization tailored for your brand!"}},"node_lead_form":{"id":"node_lead_form","type":"input","data":{"label":"Lead Capture","inputType":"phone","variableName":"visitor_phone","prompt":"Leave your contact number or email so our director can send you the full brochure & free consultation details:"}},"node_lead_thanks":{"id":"node_lead_thanks","type":"message","data":{"label":"Lead Confirmation","message":"Thank you! We have received your details. Our senior consultant will call you shortly."}},"node_ai_faq":{"id":"node_ai_faq","type":"gemini_ai","data":{"label":"AI Knowledge Bot","fallbackText":"I am here to answer your questions. Feel free to ask anything about our courses, timings, and fees!","model":"gemini-1.5-flash"}},"node_handoff":{"id":"node_handoff","type":"handoff","data":{"label":"Transfer to Human","department":"Admissions & Support","message":"Connecting you to our next available agent. Please stay online..."}},"node_end":{"id":"node_end","type":"end","data":{"label":"Conversation End","csatEnabled":true,"closingMessage":"Thank you for chatting with us! Have a wonderful day ahead."}}}}',
1, 1, NOW(), NOW());

-- Default Canned Responses
INSERT IGNORE INTO `chat_canned_responses` (`id`, `shortcut`, `title`, `content`, `category`, `created_at`, `updated_at`) VALUES
(1, '!hello', 'Standard Greeting', 'Hello! Thank you for reaching out to us today. How can I help you?', 'General', NOW(), NOW()),
(2, '!hours', 'Office Hours', 'Our admissions and counseling team is available Monday through Saturday from 9:00 AM to 6:00 PM.', 'Info', NOW(), NOW()),
(3, '!admissions', 'Coaching Admissions', 'Our new batches are commencing soon! Please provide your preferred wing/course and contact number.', 'Admissions', NOW(), NOW());

SET FOREIGN_KEY_CHECKS = 1;
