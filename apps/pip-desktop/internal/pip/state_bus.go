package pip

import "sync"

// StateBus broadcasts PipState changes to desktop observers (Wails events, system tray).
type StateBus struct {
	mu        sync.RWMutex
	listeners []func(PipState)
}

// NewStateBus creates a new StateBus.
func NewStateBus() *StateBus {
	return &StateBus{}
}

// Subscribe registers a callback invoked whenever PipState updates.
func (b *StateBus) Subscribe(fn func(PipState)) {
	if b == nil || fn == nil {
		return
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	b.listeners = append(b.listeners, fn)
}

func (b *StateBus) emit(state PipState) {
	if b == nil {
		return
	}
	b.mu.RLock()
	listeners := append([]func(PipState){}, b.listeners...)
	b.mu.RUnlock()

	for _, fn := range listeners {
		fn(state)
	}
}
