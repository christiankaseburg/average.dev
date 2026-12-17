package pip

import "testing"

func TestStateBusBroadcast(t *testing.T) {
	t.Parallel()

	var nilBus *StateBus
	nilBus.Subscribe(func(PipState) {})
	nilBus.emit(PipState{})

	bus := NewStateBus()
	bus.Subscribe(nil)

	var received []string
	bus.Subscribe(func(s PipState) {
		if len(s.PinnedCards) > 0 {
			received = append(received, s.PinnedCards[0].ActiveCorner)
		}
	})
	bus.Subscribe(func(s PipState) {
		if len(s.PinnedCards) > 0 {
			received = append(received, s.PinnedCards[0].MonitorName)
		}
	})

	bus.emit(PipState{
		PinnedCards: []PinnedCard{
			{ActiveCorner: CornerBottomRight, MonitorName: "DISPLAY1"},
		},
	})

	if len(received) != 2 || received[0] != CornerBottomRight || received[1] != "DISPLAY1" {
		t.Fatalf("unexpected state bus deliveries: %v", received)
	}
}
