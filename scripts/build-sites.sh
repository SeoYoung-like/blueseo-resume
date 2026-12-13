#!/usr/bin/env bash
# 기본 사이트(_site)와 E2E 원고 fixture 사이트(_site-<이름>)를 빌드한다(T010, plan.md 테스트 전략).
# Docker 공식 ruby:3.3-bookworm 컨테이너 안에서 저장소 루트를 작업 폴더로 실행한다.
#
# fixture 빌드: docs/를 컨테이너 임시 폴더에 복사(기획 폴더 NNN-* 제외)한 뒤
# tests/fixtures/sites/<이름>/.fixture-remove가 있으면 거기 적힌 경로(docs 기준 상대 glob, 한 줄에 하나, # 주석)를 지우고,
# tests/fixtures/sites/<이름>/의 파일을 같은 상대 경로에 덮어쓰고 같은 baseurl로 빌드한다.
# 빌드에 쓴 원고(_data, about.md, projects/)는 그대로 _fixture-docs/<이름>/에 남긴다(시험이 같은 원고로 검사기를 실행).
# 저장소에는 결과 _site-<이름>/과 _fixture-docs/<이름>/만 남는다(.gitignore 대상).
set -euo pipefail

BASEURL="${BASEURL:-/blueseo-resume}"

bundle install --quiet
bundle exec jekyll build --source docs --destination _site --baseurl "$BASEURL"

for dir in tests/fixtures/sites/*/; do
  name="$(basename "$dir")"
  src="$(mktemp -d)"
  tar -C docs --exclude='./[0-9][0-9][0-9]-*' --exclude='./.jekyll-cache' -cf - . | tar -C "$src" -xf -
  if [ -f "$dir.fixture-remove" ]; then
    while IFS= read -r line || [ -n "$line" ]; do
      line="${line%$'\r'}"
      case "$line" in ''|'#'*) continue ;; esac
      case "$line" in /*|*..*) echo "잘못된 .fixture-remove 경로($name): $line" >&2; exit 1 ;; esac
      matched=0
      for target in "$src"/$line; do
        [ -e "$target" ] || continue
        rm -rf -- "$target"
        matched=1
      done
      [ "$matched" = 1 ] || { echo ".fixture-remove 경로가 원고에 없음($name): $line" >&2; exit 1; }
    done < "$dir.fixture-remove"
  fi
  cp -a "$dir". "$src"/
  rm -f "$src/.fixture-remove"
  echo "### fixture: $name"
  bundle exec jekyll build --source "$src" --destination "_site-$name" --baseurl "$BASEURL"
  rm -rf "_fixture-docs/$name"
  mkdir -p "_fixture-docs/$name"
  for part in _data about.md projects; do
    if [ -e "$src/$part" ]; then cp -a "$src/$part" "_fixture-docs/$name/"; fi
  done
  rm -rf "$src"
done
