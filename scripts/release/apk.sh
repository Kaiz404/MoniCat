#!/usr/bin/env bash
# Puts the APK Google Play signed for the newest android/v* tag on that tag's GitHub Release as
# monicat.apk, the file https://monicat.app links to. It does nothing when the release already has it,
# and finishes one an earlier run left as a draft or without the file. --file takes an APK downloaded
# by hand from Play Console; --dry-run stops before the publish.
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
source "$here/../../apps/mobile/scripts/device/env.sh"

usage() {
  echo "usage: apk.sh [--dry-run] [--file <path>]" >&2
  exit 2
}

dry_run=false file=
while (($#)); do
  case $1 in
    --dry-run) dry_run=true ;;
    --file) file=$(realpath -- "${2:?--file needs a path}") && shift ;;
    *) usage ;;
  esac
  shift
done

die() {
  echo "apk.sh: $*" >&2
  exit 1
}
step() { echo "== $*"; }

cd "$(git -C "$here" rev-parse --show-toplevel)"
git fetch -q --tags origin
tag=$(git tag -l 'android/v*' --sort=-creatordate | head -n 1)
[[ $tag =~ ^android/v([^+]+)\+([0-9]+)$ ]] || die "no android/v<versionName>+<versionCode> tag, got '$tag'"
version_name=${BASH_REMATCH[1]} version_code=${BASH_REMATCH[2]}

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# "<isDraft> <has the file>". An upload that died leaves an asset that is not in state "uploaded".
if ! release=$(gh release view "$tag" --json isDraft,assets \
  --jq '"\(.isDraft) \(any(.assets[]; .name == "monicat.apk" and .state == "uploaded"))"' 2>"$work/err"); then
  grep -q 'release not found' "$work/err" || die "gh could not read the release $tag: $(<"$work/err")"
  release=
fi
if [[ $release == "false true" ]]; then
  echo "release $tag already has monicat.apk"
  exit 0
fi

apk=$work/monicat.apk
if [[ -n $file ]]; then
  cp -- "$file" "$apk"
else
  step "download the universal APK of versionCode $version_code from Play"
  for attempt in {1..10}; do
    status=0
    node "$here/play.mjs" apk --version-code "$version_code" --out "$apk" || status=$?
    # 3 is play.mjs's "not made yet"; any other failure won't fix itself.
    ((status == 3 && attempt < 10)) || break
    sleep 30
  done
  ((status == 0)) || die "no APK from Play"
fi

step "verify the APK"
build_tool() {
  command -v "$1" || compgen -G "$ANDROID_HOME/build-tools/*/$1" | sort -V | tail -n 1 | grep . ||
    die "no $1 on PATH or in $ANDROID_HOME/build-tools"
}
apksigner=$(build_tool apksigner)
aapt2=$(build_tool aapt2)
# The Play app signing key (docs/SETUP.md, Play upload bundle). Play also adds a source stamp, whose
# "Source Stamp Signer" line is not the APK's signer, and a separate signer for Android 17 (API 37) and
# later, so the check covers the versions the registered key serves. build-tools 37 prints
# "V3.0 Signer: certificate", older ones "Signer #1 certificate".
play_sha1=9292d189cb91f6585c20c20eca964ac0e542d597
certs=$("$apksigner" verify --print-certs --max-sdk-version 36 "$apk") || die "apksigner could not verify the APK"
signer=$(sed -nE '/^Source Stamp/d; s/^.*Signer.* certificate SHA-1 digest: //p' <<<"$certs" | tr -d '\r' | sort -u)
[[ $signer == "$play_sha1" ]] || die "the APK is signed by ${signer:-nobody}, not the Play app signing key $play_sha1"
badging=$("$aapt2" dump badging "$apk") || die "aapt2 could not read the APK"
package=$(sed -n "s/^package: name='\([^']*\)' versionCode='\([^']*\)'.*/\1 \2/p" <<<"$badging")
[[ $package == "com.monicat.android $version_code" ]] ||
  die "the APK is '$package', not com.monicat.android $version_code"
# Play's automatic protection adds a check that sends anyone who didn't install from Play to the Play
# Store instead of opening the app.
manifest=$("$aapt2" dump xmltree --file AndroidManifest.xml "$apk") || die "aapt2 could not read the manifest"
[[ $manifest != *com.pairip.licensecheck* ]] ||
  die "this APK opens only when installed from Play: turn off automatic protection in Play Console and release a new build (docs/SETUP.md, APK download)"
echo "signed by the Play app signing key; $package"

if $dry_run; then
  echo "dry run: would publish monicat.apk on the release $tag and mark it latest"
  exit 0
fi

step "publish $tag"
title="MoniCat $version_name for Android"
notes="Android APK of build $version_code, signed by Google Play."
if [[ -z $release ]]; then
  gh release create "$tag" "$apk" --verify-tag --latest --title "$title" --notes "$notes"
else
  gh release upload "$tag" "$apk" --clobber
  gh release edit "$tag" --verify-tag --draft=false --latest --title "$title" --notes "$notes"
fi
