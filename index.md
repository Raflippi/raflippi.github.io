---
layout: default
title: 홈
permalink: /
---
<section class="hero">
  <h1>{{ site.title }}</h1>
  <p>프로젝트·드로잉·작품과, 날짜별로 남긴 글을 한곳에 모읍니다.</p>
</section>

<section class="section" aria-labelledby="recent-posts">
  <div class="section-head">
    <h2 id="recent-posts">최근 글</h2>
    <a href="{{ '/글/' | relative_url }}">글 모두 보기</a>
  </div>
  {% if site.posts.size == 0 %}
    <p class="empty">아직 올린 글이 없습니다.</p>
  {% else %}
    <ul class="entry-list">
      {% for post in site.posts limit: 8 %}
        <li>
          <time datetime="{{ post.date | date: '%Y-%m-%d' }}">{{ post.date | date: '%Y.%m.%d' }}</time>
          <a href="{{ post.url | relative_url }}">{{ post.title }}</a>
          {% if post.example %}<span class="badge">예시</span>{% endif %}
        </li>
      {% endfor %}
    </ul>
  {% endif %}
</section>

<section class="section" aria-labelledby="recent-works">
  <div class="section-head">
    <h2 id="recent-works">최근 기록</h2>
    <a href="{{ '/기록/' | relative_url }}">기록 모두 보기</a>
  </div>
  {% assign recent_works = site.works | sort: "date" | reverse %}
  {% if recent_works.size == 0 %}
    <p class="empty">아직 올린 작업이 없습니다.</p>
  {% else %}
    <ul class="entry-list">
      {% for work in recent_works limit: 3 %}
        <li>
          {% if work.date %}
            <time datetime="{{ work.date | date: '%Y-%m-%d' }}">{{ work.date | date: '%Y.%m.%d' }}</time>
          {% else %}
            <span class="meta"></span>
          {% endif %}
          <a href="{{ work.url | relative_url }}">{{ work.title }}</a>
          <span>
            {% if work.kind %}<span class="kind">{{ work.kind }}</span>{% endif %}
            {% if work.example %}<span class="badge">예시</span>{% endif %}
          </span>
        </li>
      {% endfor %}
    </ul>
  {% endif %}
</section>
