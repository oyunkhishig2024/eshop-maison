-- Тестүүд "эхний ангилал"-ыг ашигладаг.
INSERT INTO categories (slug, name, image_url) VALUES ('ci-category', 'CI ангилал', '/images/cat-ceramics.jpg') ON CONFLICT DO NOTHING;
