# gia-blog
giafamilysns.com/blog 화면을 만드는 Cloudflare Worker. 글은 Supabase `blog_posts` 표에 있고, Netlify가 /blog 요청을 이 Worker로 넘김 (deploy/netlify.toml).

- `worker.js`: Cloudflare에 올라가 있는 코드 사본 (고치면 Cloudflare `gia-blog` Worker에도 같이 올릴 것)
- 조회수: 글·목록 화면이 열리면 브라우저가 `site_hit('blog/<slug>')`를 한 번 부름. 검색 로봇은 세지 않음. 날짜·화면 이름·횟수만 `site_stats`에 남김
- 자동 글쓰기: 매주 화·금 오후 2:43(한국 시간) 예약 작업이 `blog_plan`의 다음 주제로 글 1개를 써서 `blog_posts`에 넣음
- 운영 대시보드 '마케팅 · 블로그' 칸은 `admin_blog()` 함수로 예약·게시·조회수를 읽음
