//go:build windows

package win32

import (
	"bytes"
	"encoding/base64"
	"image"
	"image/png"
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	gclpHIcon       int32   = -14
	gclpHIconSm     int32   = -34
	wmGetIcon       uintptr = 0x007F
	iconSmall2      uintptr = 2
	iconBig         uintptr = 1
	iconSmall       uintptr = 0
	smtoAbortIfHung uintptr = 0x0002
	shgfiIcon       uint32  = 0x000000100
	shgfiSmallIcon  uint32  = 0x000000001
)

type shFileInfoW struct {
	hIcon         uintptr
	iIcon         int32
	dwAttributes  uint32
	szDisplayName [260]uint16
	szTypeName    [80]uint16
}

type iconInfo struct {
	fIcon    int32
	xHotspot uint32
	yHotspot uint32
	hbmMask  uintptr
	hbmColor uintptr
}

type winBitmap struct {
	bmType       int32
	bmWidth      int32
	bmHeight     int32
	bmWidthBytes int32
	bmPlanes     uint16
	bmBitsPixel  uint16
	bmBits       uintptr
}

func extractWindowIconDataURL(hwnd uintptr, exePath string) string {
	hIcon, owned := findWindowIcon(hwnd, exePath)
	if hIcon == 0 {
		return ""
	}
	if owned {
		defer func() {
			_, _, _ = procDestroyIcon.Call(hIcon)
		}()
	}

	img := iconToNRGBA(hIcon)
	if img == nil {
		return ""
	}

	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		return ""
	}
	return "data:image/png;base64," + base64.StdEncoding.EncodeToString(buf.Bytes())
}

func findWindowIcon(hwnd uintptr, exePath string) (uintptr, bool) {
	iconTypes := []uintptr{iconSmall2, iconSmall, iconBig}
	for _, kind := range iconTypes {
		var result uintptr
		ret, _, _ := procSendMessageTimeoutW.Call(
			hwnd,
			wmGetIcon,
			kind,
			0,
			smtoAbortIfHung,
			50,
			uintptr(unsafe.Pointer(&result)),
		)
		if ret != 0 && result != 0 {
			return result, false
		}
	}

	if h := getClassLongPtr(hwnd, gclpHIconSm); h != 0 {
		return h, false
	}
	if h := getClassLongPtr(hwnd, gclpHIcon); h != 0 {
		return h, false
	}
	if exePath != "" {
		return extractShellFileIcon(exePath), true
	}
	return 0, false
}

func extractShellFileIcon(path string) uintptr {
	utf16Path, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return 0
	}
	var info shFileInfoW
	ret, _, _ := procSHGetFileInfoW.Call(
		uintptr(unsafe.Pointer(utf16Path)),
		0,
		uintptr(unsafe.Pointer(&info)),
		unsafe.Sizeof(info),
		uintptr(shgfiIcon|shgfiSmallIcon),
	)
	if ret == 0 {
		return 0
	}
	return info.hIcon
}

func iconToNRGBA(hIcon uintptr) *image.NRGBA {
	var ii iconInfo
	ret, _, _ := procGetIconInfo.Call(hIcon, uintptr(unsafe.Pointer(&ii)))
	if ret == 0 {
		return nil
	}
	if ii.hbmMask != 0 {
		defer func() { _, _, _ = procDeleteObject.Call(ii.hbmMask) }()
	}
	if ii.hbmColor != 0 {
		defer func() { _, _, _ = procDeleteObject.Call(ii.hbmColor) }()
	}
	if ii.hbmColor == 0 {
		return nil
	}

	var bmp winBitmap
	objRet, _, _ := procGetObjectW.Call(ii.hbmColor, unsafe.Sizeof(bmp), uintptr(unsafe.Pointer(&bmp)))
	if objRet == 0 || bmp.bmWidth <= 0 || bmp.bmHeight <= 0 || bmp.bmWidth > 256 || bmp.bmHeight > 256 {
		return nil
	}

	w := int(bmp.bmWidth)
	h := int(bmp.bmHeight)
	pixels := make([]byte, w*h*4)

	bih := bitmapInfoHeader{
		biSize:        uint32(unsafe.Sizeof(bitmapInfoHeader{})),
		biWidth:       bmp.bmWidth,
		biHeight:      -bmp.bmHeight, // top-down DIB
		biPlanes:      1,
		biBitCount:    32,
		biCompression: biRGB,
	}

	hdc, _, _ := procGetDC.Call(0)
	if hdc == 0 {
		return nil
	}
	defer func() { _, _, _ = procReleaseDC.Call(0, hdc) }()

	scanLines, _, _ := procGetDIBits.Call(
		hdc,
		ii.hbmColor,
		0,
		uintptr(h),
		uintptr(unsafe.Pointer(&pixels[0])),
		uintptr(unsafe.Pointer(&bih)),
		uintptr(dibRGBColors),
	)
	if scanLines == 0 {
		return nil
	}

	return BGRAToNRGBA(pixels, w, h)
}
