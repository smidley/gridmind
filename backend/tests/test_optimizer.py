"""Tests for GridMind Optimize functionality."""

import pytest
from datetime import datetime
from unittest.mock import patch
from zoneinfo import ZoneInfo


class TestOptimizerState:
    """Test optimizer state management."""

    def test_get_state_returns_expected_fields(self):
        """Test get_state returns all expected fields."""
        with patch("automation.optimizer.setup_store") as mock_store:
            mock_store.get.return_value = None
            mock_store.get_timezone.return_value = "America/Los_Angeles"

            from automation.optimizer import get_state, _state

            # Reset state
            _state["enabled"] = False
            _state["phase"] = "idle"

            state = get_state()

            assert "enabled" in state
            assert "phase" in state
            assert "peak_start_hour" in state
            assert "peak_end_hour" in state
            assert "buffer_minutes" in state
            assert "min_reserve_pct" in state

    def test_phase_persists_to_store(self):
        """Test _set_phase persists phase to setup_store."""
        with patch("automation.optimizer.setup_store") as mock_store:
            mock_store.get_timezone.return_value = "America/Los_Angeles"

            from automation.optimizer import _set_phase, _state

            _set_phase("dumping")

            mock_store.set.assert_any_call("gridmind_optimize_phase", "dumping")
            assert _state["phase"] == "dumping"


class TestTOUPeriodDetection:
    """Test TOU period detection logic."""

    def test_on_peak_detected_correctly(self):
        """Test ON_PEAK is detected during peak hours (uses manual fallback)."""
        with patch("tesla.commands._cached_site_config", None):
            from automation.optimizer import _get_tou_peak_info, _state

            _state["peak_start_hour"] = 17
            _state["peak_end_hour"] = 21

            tz = ZoneInfo("America/Los_Angeles")
            peak_time = datetime(2024, 1, 15, 18, 0, tzinfo=tz)

            result = _get_tou_peak_info(peak_time)

            assert result["in_peak"] is True
            assert result["source"] == "manual"

    def test_off_peak_detected_correctly(self):
        """Test OFF_PEAK (night) is detected correctly."""
        with patch("tesla.commands._cached_site_config", None):
            from automation.optimizer import _get_tou_peak_info, _state

            _state["peak_start_hour"] = 17
            _state["peak_end_hour"] = 21

            tz = ZoneInfo("America/Los_Angeles")
            off_peak_time = datetime(2024, 1, 15, 22, 0, tzinfo=tz)

            result = _get_tou_peak_info(off_peak_time)

            assert result["in_peak"] is False
            assert result["source"] == "manual"

    def test_before_peak_not_in_peak(self):
        """Test time before peak is not detected as peak."""
        with patch("tesla.commands._cached_site_config", None):
            from automation.optimizer import _get_tou_peak_info, _state

            _state["peak_start_hour"] = 17
            _state["peak_end_hour"] = 21

            tz = ZoneInfo("America/Los_Angeles")
            before_peak = datetime(2024, 1, 15, 10, 0, tzinfo=tz)

            result = _get_tou_peak_info(before_peak)

            assert result["in_peak"] is False


# --- Stored-tariff (self-hosted) peak derivation ---
#
# These exercise the user-configured tariff path added in optimizer.py:
# _load_stored_tariff / _peak_period_names / _stored_tariff_peak_info /
# _stored_tariff_peak_start_hour, reached when Tesla's cached site config has no
# TOU data. Dates: 2024-01-15 is a Monday (weekday 0), 2024-01-13 a Saturday
# (weekday 5). The tariff JSON shape mirrors the cloud /site/tariff schema:
#   {"rate_type": "tou", "periods": [
#       {"name": "on_peak", "rate": 0.45, "start_hour": 17, "end_hour": 21,
#        "days": [0,1,2,3,4]}, ...]}
# days are 0=Mon..6=Sun (omitted/None == all days); hours 0-24; ranges may wrap.

TZ = ZoneInfo("America/Los_Angeles")


def _tou_tariff():
    """A weekday-only 2-tier TOU tariff with an explicit on_peak period."""
    return {
        "rate_type": "tou",
        "periods": [
            {"name": "off_peak", "rate": 0.12, "start_hour": 0, "end_hour": 17,
             "days": [0, 1, 2, 3, 4, 5, 6]},
            {"name": "on_peak", "rate": 0.45, "start_hour": 17, "end_hour": 21,
             "days": [0, 1, 2, 3, 4]},
            {"name": "off_peak_evening", "rate": 0.12, "start_hour": 21, "end_hour": 24,
             "days": [0, 1, 2, 3, 4, 5, 6]},
        ],
    }


class TestStoredTariffPeakInfo:
    """Test the self-hosted stored-tariff peak derivation path."""

    def test_on_peak_matched_by_name_in_window(self):
        """on_peak period matched by name within its days+hours window returns peak info."""
        with patch("tesla.commands._cached_site_config", None), \
             patch("automation.optimizer.setup_store") as mock_store:
            mock_store.get.side_effect = lambda k, *a: _tou_tariff() if k == "tariff" else None

            from automation.optimizer import _get_tou_peak_info

            # Monday 18:00 -> inside the 17-21 on_peak window
            result = _get_tou_peak_info(datetime(2024, 1, 15, 18, 0, tzinfo=TZ))

            assert result["source"] == "tariff"
            assert result["in_peak"] is True
            assert result["period_name"] == "ON_PEAK"
            assert result["peak_end_minutes"] == 21 * 60

    def test_off_peak_within_tariff_not_peak(self):
        """A non-peak period inside the tariff returns in_peak False (source tariff)."""
        with patch("tesla.commands._cached_site_config", None), \
             patch("automation.optimizer.setup_store") as mock_store:
            mock_store.get.side_effect = lambda k, *a: _tou_tariff() if k == "tariff" else None

            from automation.optimizer import _get_tou_peak_info

            # Monday 10:00 -> inside off_peak (0-17) window
            result = _get_tou_peak_info(datetime(2024, 1, 15, 10, 0, tzinfo=TZ))

            assert result["source"] == "tariff"
            assert result["in_peak"] is False
            assert result["peak_end_minutes"] is None

    def test_fallback_to_highest_rate_when_no_on_peak_name(self):
        """When no period is named on_peak, the highest-rate period is treated as peak."""
        tariff = {
            "rate_type": "tou",
            "periods": [
                {"name": "standard", "rate": 0.15, "start_hour": 0, "end_hour": 16,
                 "days": [0, 1, 2, 3, 4, 5, 6]},
                # Highest rate, but NOT named on_peak -> should become the peak window
                {"name": "super_peak", "rate": 0.55, "start_hour": 16, "end_hour": 20,
                 "days": [0, 1, 2, 3, 4, 5, 6]},
                {"name": "evening", "rate": 0.20, "start_hour": 20, "end_hour": 24,
                 "days": [0, 1, 2, 3, 4, 5, 6]},
            ],
        }
        with patch("tesla.commands._cached_site_config", None), \
             patch("automation.optimizer.setup_store") as mock_store:
            mock_store.get.side_effect = lambda k, *a: tariff if k == "tariff" else None

            from automation.optimizer import _get_tou_peak_info

            # Monday 17:00 -> inside super_peak (16-20), the highest-rate period
            result = _get_tou_peak_info(datetime(2024, 1, 15, 17, 0, tzinfo=TZ))

            assert result["source"] == "tariff"
            assert result["in_peak"] is True
            assert result["period_name"] == "SUPER_PEAK"
            assert result["peak_end_minutes"] == 20 * 60

    def test_weekday_filtering_excludes_weekend(self):
        """A weekday-only on_peak period does NOT match on an excluded day (Saturday)."""
        with patch("tesla.commands._cached_site_config", None), \
             patch("automation.optimizer.setup_store") as mock_store:
            mock_store.get.side_effect = lambda k, *a: _tou_tariff() if k == "tariff" else None

            from automation.optimizer import _get_tou_peak_info

            # Saturday 18:00 -> on_peak restricted to Mon-Fri, so we fall into the
            # all-days off_peak_evening? No: 18:00 is not in off_peak (0-17) nor
            # off_peak_evening (21-24). on_peak is excluded on Sat -> no period
            # matches -> off-peak default.
            result = _get_tou_peak_info(datetime(2024, 1, 13, 18, 0, tzinfo=TZ))

            assert result["source"] == "tariff"
            assert result["in_peak"] is False
            assert result["period_name"] == "OFF_PEAK"

    def test_overnight_wrap_matches_across_midnight(self):
        """An overnight on_peak window (22 -> 6) matches both before and after midnight."""
        tariff = {
            "rate_type": "tou",
            "periods": [
                {"name": "on_peak", "rate": 0.50, "start_hour": 22, "end_hour": 6,
                 "days": [0, 1, 2, 3, 4, 5, 6]},
                {"name": "off_peak", "rate": 0.10, "start_hour": 6, "end_hour": 22,
                 "days": [0, 1, 2, 3, 4, 5, 6]},
            ],
        }
        with patch("tesla.commands._cached_site_config", None), \
             patch("automation.optimizer.setup_store") as mock_store:
            mock_store.get.side_effect = lambda k, *a: tariff if k == "tariff" else None

            from automation.optimizer import _get_tou_peak_info

            # 23:00 (after start, before midnight) -> in peak
            late = _get_tou_peak_info(datetime(2024, 1, 15, 23, 0, tzinfo=TZ))
            assert late["in_peak"] is True
            assert late["period_name"] == "ON_PEAK"
            # peak_end_minutes uses (end % 24 or 24) * 60 -> 6 * 60
            assert late["peak_end_minutes"] == 6 * 60

            # 02:00 (after midnight, before end) -> still in peak
            early = _get_tou_peak_info(datetime(2024, 1, 15, 2, 0, tzinfo=TZ))
            assert early["in_peak"] is True

            # 12:00 (midday) -> off-peak
            midday = _get_tou_peak_info(datetime(2024, 1, 15, 12, 0, tzinfo=TZ))
            assert midday["in_peak"] is False

    def test_flat_rate_tariff_returns_none(self):
        """A flat-rate tariff yields no stored peak window (falls back to manual)."""
        flat = {"rate_type": "flat", "periods": []}
        with patch("tesla.commands._cached_site_config", None), \
             patch("automation.optimizer.setup_store") as mock_store:
            mock_store.get.side_effect = lambda k, *a: flat if k == "tariff" else None

            from automation.optimizer import _stored_tariff_peak_info, _get_tou_peak_info, _state

            # Direct: stored derivation returns None for flat rate
            assert _stored_tariff_peak_info(datetime(2024, 1, 15, 18, 0, tzinfo=TZ)) is None

            # And _get_tou_peak_info therefore falls back to manual hours
            _state["peak_start_hour"] = 17
            _state["peak_end_hour"] = 21
            result = _get_tou_peak_info(datetime(2024, 1, 15, 18, 0, tzinfo=TZ))
            assert result["source"] == "manual"
            assert result["in_peak"] is True

    def test_no_stored_tariff_returns_none(self):
        """No stored tariff -> stored derivation returns None and optimizer uses manual."""
        with patch("tesla.commands._cached_site_config", None), \
             patch("automation.optimizer.setup_store") as mock_store:
            mock_store.get.return_value = None  # no "tariff" key

            from automation.optimizer import _stored_tariff_peak_info, _get_tou_peak_info, _state

            assert _stored_tariff_peak_info(datetime(2024, 1, 15, 18, 0, tzinfo=TZ)) is None

            _state["peak_start_hour"] = 17
            _state["peak_end_hour"] = 21
            result = _get_tou_peak_info(datetime(2024, 1, 15, 18, 0, tzinfo=TZ))
            assert result["source"] == "manual"


class TestStoredTariffPeakStartHour:
    """Test _stored_tariff_peak_start_hour / _get_peak_start_hour over stored tariff."""

    def test_returns_configured_peak_start_hour(self):
        """_stored_tariff_peak_start_hour returns the on_peak start hour for the day."""
        with patch("tesla.commands._cached_site_config", None), \
             patch("automation.optimizer.setup_store") as mock_store:
            mock_store.get.side_effect = lambda k, *a: _tou_tariff() if k == "tariff" else None

            from automation.optimizer import _stored_tariff_peak_start_hour, _get_peak_start_hour

            # Monday -> on_peak starts at 17
            assert _stored_tariff_peak_start_hour(datetime(2024, 1, 15, 8, 0, tzinfo=TZ)) == 17
            # _get_peak_start_hour should surface the same value via the stored path
            assert _get_peak_start_hour(datetime(2024, 1, 15, 8, 0, tzinfo=TZ)) == 17

    def test_returns_none_on_excluded_day(self):
        """_stored_tariff_peak_start_hour returns None on a day the peak doesn't run."""
        with patch("tesla.commands._cached_site_config", None), \
             patch("automation.optimizer.setup_store") as mock_store:
            mock_store.get.side_effect = lambda k, *a: _tou_tariff() if k == "tariff" else None

            from automation.optimizer import _stored_tariff_peak_start_hour, _get_peak_start_hour, _state

            # Saturday -> weekday-only on_peak doesn't apply -> None
            assert _stored_tariff_peak_start_hour(datetime(2024, 1, 13, 8, 0, tzinfo=TZ)) is None

            # _get_peak_start_hour then falls back to the manual peak_start_hour
            _state["peak_start_hour"] = 17
            assert _get_peak_start_hour(datetime(2024, 1, 13, 8, 0, tzinfo=TZ)) == 17

