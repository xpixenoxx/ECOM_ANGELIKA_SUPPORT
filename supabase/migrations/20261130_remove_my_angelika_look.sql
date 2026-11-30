-- Remove deprecated #MyAngelikaLook / instagram_feed community gallery section
DELETE FROM public.content_blocks
WHERE key = 'my-angelika-look'
   OR type = 'instagram_feed';
