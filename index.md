---
layout: default
title: Raflippi
permalink: /
body_class: is-home
---
{% assign works_real = site.works | where_exp: "w", "w.example != true" | sort: "date" | reverse %}
{% assign works_ex = site.works | where: "example", true | sort: "date" | reverse %}
{% assign recent_works = works_real | concat: works_ex %}
<div class="ruler" role="img" aria-label="시간선 {{ site.time | date: '%Y' }}">
  <div class="frame"><div class="g6"><div class="ruler-col">
    <div class="ruler-body" id="ruler" style="--now: 0.80">
      <span class="axis"></span>
      <span class="ticks" id="ruler-ticks"></span>
      <span class="mark" id="ruler-mark"></span>
      <span class="lvl now">{{ site.time | date: '%Y' }}</span>
    </div>
  </div></div></div>
</div>

<section class="floor floor-0" data-level="0" aria-label="현관">
  <div class="frame g6">
    <div class="col-main entrance">
      <h1 class="name">{{ site.display_name }}</h1>
      <p class="lede">프로젝트·드로잉·작품과, 날짜별로 남긴 글을 한곳에 모읍니다.</p>
      {% assign series_eps = site.works | where: "series", "낙서가 건축이 되다" | sort: "ep" %}
      {% assign latest_ep = series_eps | last %}
      {% if latest_ep %}
      {% assign len = latest_ep.ep | plus: 0 %}
      {% if len < 10 %}{% assign lel = len | prepend: '0' %}{% else %}{% assign lel = len %}{% endif %}
      <p class="feature"><time datetime="{{ latest_ep.date | date: '%Y-%m-%d' }}">{{ latest_ep.date | date: '%Y.%m.%d' }}</time><a href="{{ '/낙서가-건축이-되다/' | relative_url }}">낙서가 건축이 되다</a><span class="feature-ep"><span class="no">{{ lel }}</span> · <a href="{{ latest_ep.url | relative_url }}">{{ latest_ep.title }}</a></span></p>
      {% endif %}
    </div>
  </div>
</section>

<section class="floor floor-1" data-level="3200" aria-labelledby="recent-works">
  <div class="frame">
    <div class="lv" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="g6">
      <div class="col-main">
        <div class="floor-head">
          <h2 id="recent-works">최근 기록</h2>
          <a href="{{ '/기록/' | relative_url }}">기록 모두 보기</a>
        </div>
        <ul class="recs recs-5">
          {% for work in recent_works limit: 5 %}{% include rec.html work=work %}{% endfor %}
        </ul>
      </div>
    </div>
  </div>
</section>

<section class="floor floor-2" data-level="6400" aria-labelledby="recent-posts">
  <div class="frame">
    <div class="lv" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="g6">
      <div class="col-main">
        <div class="floor-head">
          <h2 id="recent-posts">최근 글</h2>
          <a href="{{ '/글/' | relative_url }}">글 모두 보기</a>
        </div>
        <ul class="rows">
          {% for post in site.posts limit: 4 %}
          <li class="row5">
            <time datetime="{{ post.date | date: '%Y-%m-%d' }}">{{ post.date | date: '%Y.%m.%d' }}</time>
            <a href="{{ post.url | relative_url }}">{{ post.title }}</a>
          </li>
          {% endfor %}
        </ul>
      </div>
    </div>
  </div>
</section>
