#!/usr/bin/env bash
# Run in a clean UCRT64 checkout. Keep optional codecs and crypto backends
# out of the editor DLL graph. HTTPS uses Windows Schannel.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ "$MSYSTEM" == UCRT64 ]]
root="$PWD/build/windows-release"
prefix="$root/install"
mkdir -p "$root/sources" "$root/licenses" "$prefix"
winprefix=$(cygpath -m "$prefix")

dependency() {
  local name=$1 hash=$2 url=$3 license=$4
  shift 4
  local archive="$root/sources/${url##*/}" source="$root/$name"
  if [[ ! -f "$archive" ]]; then
    curl --retry 3 -fsSL "$url" -o "$archive"
  fi
  echo "$hash  $archive" | sha256sum -c -
  mkdir "$source"
  tar -xf "$archive" -C "$source" --strip-components=1
  cp "$source/$license" "$root/licenses/$name.txt"
  cmake -S "$source" -B "$source-build" -G Ninja -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_INSTALL_PREFIX="$winprefix" -DCMAKE_POLICY_VERSION_MINIMUM=3.5 \
    -DBUILD_SHARED_LIBS=ON -DBUILD_TESTING=OFF "$@"
  cmake --build "$source-build" --target install --parallel 4
}

# The separate MSYS2 libiconv DLL needs its matching build recipe and sources.
iconv=mingw-w64-libiconv-1.19.1-1.src.tar.zst
if [[ ! -f "$root/sources/$iconv" ]]; then
  curl --retry 3 -fsSL "https://repo.msys2.org/mingw/sources/$iconv" -o "$root/sources/$iconv"
fi

dependency freetype 93cd47eb719c325107f2d3cf087d06299e944c3b48a40b55537302304dea1dd5 \
  https://download.savannah.gnu.org/releases/freetype/freetype-2.15.0.tar.xz LICENSE.TXT \
  -DFT_DISABLE_BZIP2=ON -DFT_DISABLE_HARFBUZZ=ON -DFT_DISABLE_BROTLI=ON -DFT_DISABLE_PNG=ON
cp "$root/freetype/docs/GPLv2.TXT" "$root/licenses/freetype-GPLv2.txt"

dependency curl ceb3210eb2fb7b7fe7f461fb128da4eb7e71214717d7418ecfd01149041e7822 \
  https://curl.se/download/curl-8.24.0.tar.bz2 COPYING \
  -DBUILD_CURL_EXE=OFF -DBUILD_EXAMPLES=OFF -DBUILD_LIBCURL_DOCS=OFF -DBUILD_MISC_DOCS=OFF \
  -DENABLE_CURL_MANUAL=OFF -DCURL_USE_SCHANNEL=ON -DCURL_USE_OPENSSL=OFF -DCURL_USE_LIBPSL=OFF \
  -DCURL_USE_LIBSSH2=OFF -DUSE_NGHTTP2=OFF -DCURL_BROTLI=OFF -DCURL_ZSTD=OFF -DUSE_LIBIDN2=OFF \
  -DCURL_DISABLE_LDAP=ON -DCURL_DISABLE_LDAPS=ON

dependency libarchive a3dc0872b1b39da34dc18ef1b944f0f11ffd37425d70ae04be679279f1cf43d2 \
  https://www.libarchive.org/downloads/libarchive-3.8.11.tar.xz COPYING \
  -DENABLE_OPENSSL=OFF -DENABLE_MBEDTLS=OFF -DENABLE_NETTLE=OFF -DENABLE_ICONV=OFF \
  -DENABLE_BZip2=OFF -DENABLE_LZ4=OFF -DENABLE_LZMA=OFF -DENABLE_ZSTD=OFF -DENABLE_LIBB2=OFF \
  -DENABLE_PCREPOSIX=OFF -DENABLE_PCRE2POSIX=OFF -DENABLE_LIBXML2=OFF -DENABLE_EXPAT=OFF \
  -DENABLE_TAR=OFF -DENABLE_CPIO=OFF -DENABLE_CAT=OFF -DENABLE_TEST=OFF -DENABLE_WERROR=OFF

dependency SDL2_image 393f5efb50536ec13ca4f4affb69cc9966d3c3f969e6c5e701faddf9f9785381 \
  https://github.com/libsdl-org/SDL_image/releases/download/release-2.8.12/SDL2_image-2.8.12.tar.gz LICENSE.txt \
  -DSDL2IMAGE_SAMPLES=OFF -DSDL2IMAGE_TESTS=OFF -DSDL2IMAGE_VENDORED=OFF \
  -DSDL2IMAGE_AVIF=OFF -DSDL2IMAGE_JXL=OFF -DSDL2IMAGE_TIF=OFF -DSDL2IMAGE_WEBP=OFF \
  -DSDL2IMAGE_PNG_SHARED=OFF -DSDL2IMAGE_JPG_SHARED=OFF

export PKG_CONFIG_PATH="$prefix/lib/pkgconfig"
export LIBRESPRITE_BUILD_TYPE=Release
bash scripts/build-libresprite.sh "-DCMAKE_PREFIX_PATH=$winprefix;$(cygpath -m "$MINGW_PREFIX")" \
  -DCURL_NO_CURL_CMAKE=ON -DCMAKE_CXX_FLAGS_RELEASE="-O1 -DNDEBUG"
