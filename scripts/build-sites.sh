#!/usr/bin/env bash
# 기본 사이트(_site)와 E2E 원고 fixture 사이트(_site-<이름>)를 빌드한다(T010, plan.md 테스트 전략).
# Docker 공식 ruby:3.3-bookworm 컨테이너 안에서 저장소 루트를 작업 폴더로 실행한다.
#
# fixture 빌드: docs/를 컨테이너 임시 폴더에 복사(기획 폴더 NNN-* 제외)한 뒤
# tests/fixtures/sites/<이름>/의 파일을 같은 상대 경로에 덮어쓰고 같은 baseurl로 빌드한다.
# 저장소에는 결과 _site-<이름>/만 남는다(.gitignore 대상).
set -euo pipefail

BASEURL="${BASEURL:-/blueseo-resume}"

bundle install --quiet
bundle exec jekyll build --source docs --destination _site --baseurl "$BASEURL"

for dir in tests/fixtures/sites/*/; do
  name="$(basename "$dir")"
  src="$(mktemp -d)"
  tar -C docs --exclude='./[0-9][0-9][0-9]-*' --exclude='./.jekyll-cache' -cf - . | tar -C "$src" -xf -
  cp -a "$dir". "$src"/
  echo "### fixture: $name"
  bundle exec jekyll build --source "$src" --destination "_site-$name" --baseurl "$BASEURL"
  rm -rf "$src"
done
