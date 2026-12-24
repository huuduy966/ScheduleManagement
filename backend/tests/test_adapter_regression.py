from datetime import date, datetime, timezone
from unittest.mock import MagicMock, call

import pytest
from google.auth.exceptions import RefreshError

from app.services.utility.errors import AppError
from app.services.utility.google_calendar_adapter import CalendarEventPayload, GoogleCalendarAdapterService


@pytest.fixture
def service():
    return MagicMock()


@pytest.fixture
def adapter(service):
    return GoogleCalendarAdapterService(client_factory=lambda: service)


def test_list_acl_all_pages(adapter, service):
    api = service.acl.return_value
    api.list.return_value.execute.side_effect = [
        {'items': [{'id': 'first'}], 'nextPageToken': 'p2'}, {'items': [{'id': 'last'}]}]
    assert adapter.list_acl_rules('cal') == [{'id': 'first'}, {'id': 'last'}]
    assert api.list.call_args_list == [call(calendarId='cal'), call(calendarId='cal', pageToken='p2')]


def test_incremental_keeps_single_events_across_pages(adapter, service):
    api = service.events.return_value
    api.list.return_value.execute.side_effect = [
        {'nextSyncToken': 'start'}, {'nextPageToken': 'second', 'items': [{'id': 1}]},
        {'nextSyncToken': 'end', 'items': [{'id': 2}]}]
    options = dict(single_events=True, time_min=datetime.now(timezone.utc))
    _, token = adapter.list_events('cal', **options)
    assert adapter.list_events('cal', sync_token=token, **options) == ([{'id': 1}, {'id': 2}], 'end')
    first, second, last = [c.kwargs for c in api.list.call_args_list]
    assert first['singleEvents'] is True and 'timeMin' in first
    for page in (second, last):
        assert page['singleEvents'] and page['showDeleted']
        assert page['syncToken'] == 'start' and 'timeMin' not in page and 'timeMax' not in page
    assert last['pageToken'] == 'second'


@pytest.mark.parametrize('contents', ['{private-marker', '[]', '{"type":"service_account"}'])
def test_bad_credentials_do_not_leak(tmp_path, caplog, contents):
    bad = tmp_path / 'invalid.json'
    bad.write_text(contents, encoding='utf8')
    with pytest.raises(AppError) as err:
        GoogleCalendarAdapterService(service_account_file=bad).list_events('cal')
    assert err.value.code == 'LOI_GOOGLE' and err.value.status == 502
    assert 'private-marker' not in caplog.text


def test_refresh_failure_maps_to_google_error(adapter, service, caplog):
    service.events.return_value.get.return_value.execute.side_effect = RefreshError('private-marker')
    with pytest.raises(AppError) as err:
        adapter.get_event('cal', 'event')
    assert err.value.code == 'LOI_GOOGLE'
    assert 'private-marker' not in caplog.text


def test_clear_description_single_and_batch(adapter, service):
    event = CalendarEventPayload(tieu_de='Họp', ngay_bat_dau=date(2026, 12, 31),
                                 ngay_ket_thuc=date(2027, 1, 1), mo_ta=None)
    api = service.events.return_value
    adapter.update_event('cal', 'id', event)
    adapter.batch_upsert_events('cal', [('old', 'id', event), ('new', None, event)])
    assert api.patch.call_count == 2
    for request in api.patch.call_args_list:
        body = request.kwargs['body']
        assert body['description'] == ''
        assert body['end']['date'] == '2027-01-02'
    assert 'description' not in api.insert.call_args.kwargs['body']
    omitted = CalendarEventPayload(tieu_de='Giữ nguyên', ngay_bat_dau=date(2027, 1, 1),
                                   ngay_ket_thuc=date(2027, 1, 1))
    adapter.update_event('cal', 'id', omitted)
    assert 'description' not in api.patch.call_args.kwargs['body']
    event.mo_ta = 'Ghi chú mới'
    adapter.update_event('cal', 'id', event)
    assert api.patch.call_args.kwargs['body']['description'] == 'Ghi chú mới'
