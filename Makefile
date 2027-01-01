BLOOD ?= $(HOME)/.blood/bin/blood
WASM_LD ?= /opt/homebrew/opt/lld/bin/wasm-ld
PORT ?= 8088

.PHONY: all build test check cli wasm desktop serve clean

all: build

check:
	$(BLOOD) check

test:
	$(BLOOD) test

cli:
	mkdir -p bin
	$(BLOOD) build hemokit_cli.main -o bin/hemokit

wasm:
	mkdir -p web
	BLOOD_WASM_LD=$(WASM_LD) $(BLOOD) build hemokit_wasm --target wasm32-unknown-unknown --emit cdylib -o web/hemokit.wasm

desktop:
	mkdir -p bin
	$(BLOOD) build hemokit_desktop.main -o bin/hemokit-desktop

build: cli wasm desktop

serve:
	python3 -m http.server $(PORT) --directory web

clean:
	rm -rf bin/hemokit bin/hemokit-desktop web/hemokit.wasm
