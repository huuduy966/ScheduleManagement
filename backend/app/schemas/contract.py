"""HTTP contract 2.3.2. ORM models keep their existing ERD names."""
from datetime import date, datetime
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import AwareDatetime, BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


class Contract(BaseModel):
    model_config = ConfigDict(extra='forbid', from_attributes=True)


class UserCreate(Contract):
    email: EmailStr = Field(max_length=255)
    password: str = Field(min_length=8, max_length=100)
    full_name: str = Field(min_length=1, max_length=255)

    @field_validator('email')
    @classmethod
    def lowercase_email(cls, value):
        return value.lower()

    @field_validator('full_name')
    @classmethod
    def trim_name(cls, value):
        value = value.strip()
        if not value:
            raise ValueError('Name cannot be blank')
        return value


class LoginRequest(Contract):
    email: EmailStr = Field(max_length=255)
    password: str = Field(min_length=1, max_length=100)

    @field_validator('email')
    @classmethod
    def lowercase_email(cls, value):
        return value.lower()


class TokenResponse(Contract):
    access_token: str
    token_type: Literal['bearer'] = 'bearer'
    expires_in: int
    # Extension required by assignment 4.3; not present in document 2.3.2.
    refresh_token: str


class RefreshRequest(Contract):
    refresh_token: str = Field(min_length=1, max_length=8192)


class UserResponse(Contract):
    user_id: int = Field(validation_alias='ma_nd', json_schema_extra={'x-erd-column': 'Users.MaND'})
    email: str = Field(json_schema_extra={'x-erd-column': 'Users.Email'})
    full_name: str = Field(validation_alias='ho_ten', json_schema_extra={'x-erd-column': 'Users.HoTen'})
    google_linked: bool = Field(validation_alias='da_lien_ket_google')
    google_email: str | None = Field(validation_alias='email_google', json_schema_extra={'x-erd-column': 'Users.EmailGoogle'})
    created_at: datetime = Field(validation_alias='ngay_tao', json_schema_extra={'x-erd-column': 'Users.NgayTao'})


class UserUpdate(Contract):
    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    old_password: str | None = Field(default=None, min_length=1, max_length=100)
    new_password: str | None = Field(default=None, min_length=8, max_length=100)

    @model_validator(mode='after')
    def validate_update(self):
        if not self.model_fields_set or any(getattr(self, name) is None for name in self.model_fields_set):
            raise ValueError('At least one non-null field is required')
        if (self.old_password is None) != (self.new_password is None):
            raise ValueError('Both passwords are required')
        if self.full_name is not None:
            self.full_name = self.full_name.strip()
            if not self.full_name:
                raise ValueError('Name cannot be blank')
        return self


class GoogleAuthUrl(Contract):
    authorization_url: str
    state: str


class GoogleLinkRequest(Contract):
    code: str = Field(min_length=1, max_length=4096)
    state: str = Field(min_length=1, max_length=128)
    redirect_uri: str = Field(min_length=1, max_length=2048)


class EventFields(Contract):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None
    start_time: AwareDatetime | None = None
    end_time: AwareDatetime | None = None
    start_date: date | None = None
    end_date: date | None = None
    time_zone: str | None = Field(default=None, max_length=100)
    view_mode: Literal['private', 'group', 'selected'] | None = None

    @field_validator('title')
    @classmethod
    def nonblank_title(cls, value):
        if value is not None:
            value = value.strip()
            if not value:
                raise ValueError('Title cannot be blank')
        return value

    @field_validator('time_zone')
    @classmethod
    def valid_timezone(cls, value):
        if value is not None:
            try:
                ZoneInfo(value)
            except (ZoneInfoNotFoundError, ValueError, OSError):
                raise ValueError('Invalid IANA time zone') from None
        return value


class EventCreate(EventFields):
    title: str = Field(min_length=1, max_length=255)

    @model_validator(mode='after')
    def validate_times(self):
        timed = self.start_time is not None and self.end_time is not None and self.start_date is None and self.end_date is None
        all_day = self.start_date is not None and self.end_date is not None and self.start_time is None and self.end_time is None
        if not (timed or all_day) or (timed and self.end_time <= self.start_time) or (all_day and self.end_date < self.start_date):
            raise ValueError('Exactly one valid time or date interval is required')
        if self.view_mode not in (None, 'private'):
            raise ValueError('Personal events must be private')
        return self


class EventUpdate(EventFields):
    @model_validator(mode='after')
    def validate_update(self):
        if not self.model_fields_set:
            raise ValueError('At least one field is required')
        if 'title' in self.model_fields_set and self.title is None:
            raise ValueError('Title cannot be null')
        if self.view_mode not in (None, 'private') or ('view_mode' in self.model_fields_set and self.view_mode is None):
            raise ValueError('Personal events must be private')
        fields = self.model_fields_set
        for first, last in [('start_time', 'end_time'), ('start_date', 'end_date')]:
            if (first in fields) != (last in fields):
                raise ValueError('Both interval bounds must be provided')
            if first in fields and (getattr(self, first) is None or getattr(self, last) is None):
                raise ValueError('Interval bounds cannot be null')
        if 'start_time' in fields and 'start_date' in fields:
            raise ValueError('Only one interval type may be provided')
        if self.start_time is not None and self.end_time <= self.start_time:
            raise ValueError('End must be after start')
        if self.start_date is not None and self.end_date < self.start_date:
            raise ValueError('End date cannot precede start date')
        return self


class EventResponse(Contract):
    event_id: int = Field(validation_alias='ma_su_kien', json_schema_extra={'x-erd-column': 'ScheduleEvents.MaSuKien'})
    owner_id: int = Field(validation_alias='ma_nguoi_tao', json_schema_extra={'x-erd-column': 'ScheduleEvents.MaNguoiTao'})
    group_id: int | None = Field(validation_alias='ma_nhom', json_schema_extra={'x-erd-column': 'ScheduleEvents.MaNhom'})
    title: str = Field(validation_alias='tieu_de', json_schema_extra={'x-erd-column': 'ScheduleEvents.TieuDe'})
    description: str | None = Field(validation_alias='mo_ta', json_schema_extra={'x-erd-column': 'ScheduleEvents.MoTa'})
    start_time: datetime | None = Field(validation_alias='gio_bat_dau', json_schema_extra={'x-erd-column': 'ScheduleEvents.GioBatDau'})
    end_time: datetime | None = Field(validation_alias='gio_ket_thuc', json_schema_extra={'x-erd-column': 'ScheduleEvents.GioKetThuc'})
    start_date: date | None = Field(validation_alias='ngay_bat_dau', json_schema_extra={'x-erd-column': 'ScheduleEvents.NgayBatDau'})
    end_date: date | None = Field(validation_alias='ngay_ket_thuc', json_schema_extra={'x-erd-column': 'ScheduleEvents.NgayKetThuc'})
    time_zone: str | None = Field(validation_alias='mui_gio', json_schema_extra={'x-erd-column': 'ScheduleEvents.MuiGio'})
    view_mode: str = Field(validation_alias='che_do_xem', json_schema_extra={'x-erd-column': 'ScheduleEvents.CheDoXem'})
    google_event_id: str | None = Field(validation_alias='ma_su_kien_google', json_schema_extra={'x-erd-column': 'ScheduleEvents.MaSuKienGoogle'})
    sync_status: str = Field(validation_alias='trang_thai_dong_bo', json_schema_extra={'x-erd-column': 'ScheduleEvents.TrangThaiDongBo'})
    created_at: datetime = Field(validation_alias='ngay_tao', json_schema_extra={'x-erd-column': 'ScheduleEvents.NgayTao'})
    updated_at: datetime = Field(validation_alias='ngay_sua', json_schema_extra={'x-erd-column': 'ScheduleEvents.NgaySua'})

    @field_validator('view_mode', mode='before')
    @classmethod
    def translate_view_mode(cls, value):
        return {'RiengTu': 'private', 'CongKhai': 'group', 'GioiHan': 'selected'}[value]

    @field_validator('sync_status', mode='before')
    @classmethod
    def translate_sync_status(cls, value):
        return {'NoiBo': 'local_only', 'ChoDongBo': 'pending', 'DaDongBo': 'synced',
                'LoiDongBo': 'failed', 'ChoDoiSoat': 'pending'}[value]


class NoteCreate(Contract):
    content: str = Field(min_length=1, max_length=2000)
    event_id: int | None = Field(default=None, gt=0)
    group_id: int | None = Field(default=None, gt=0)

    @field_validator('content')
    @classmethod
    def nonblank(cls, value):
        if not value.strip():
            raise ValueError('Content cannot be blank')
        return value.strip()


class NoteUpdate(Contract):
    content: str = Field(min_length=1, max_length=2000)

    @field_validator('content')
    @classmethod
    def nonblank(cls, value):
        if not value.strip():
            raise ValueError('Content cannot be blank')
        return value.strip()


class NoteResponse(Contract):
    note_id: int = Field(validation_alias='ma_ghi_chu', json_schema_extra={'x-erd-column': 'WorkNotes.MaGhiChu'})
    author_id: int = Field(validation_alias='ma_nguoi_viet', json_schema_extra={'x-erd-column': 'WorkNotes.MaNguoiViet'})
    event_id: int | None = Field(validation_alias='ma_su_kien', json_schema_extra={'x-erd-column': 'WorkNotes.MaSuKien'})
    group_id: int | None = Field(validation_alias='ma_nhom', json_schema_extra={'x-erd-column': 'WorkNotes.MaNhom'})
    content: str = Field(validation_alias='noi_dung', json_schema_extra={'x-erd-column': 'WorkNotes.NoiDung'})
    created_at: datetime = Field(validation_alias='ngay_tao', json_schema_extra={'x-erd-column': 'WorkNotes.NgayTao'})
    updated_at: datetime = Field(validation_alias='ngay_sua', json_schema_extra={'x-erd-column': 'WorkNotes.NgaySua'})
