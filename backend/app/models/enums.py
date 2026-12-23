from enum import StrEnum


class CheDoXem(StrEnum):
    RiengTu = "RiengTu"    # lịch cá nhân
    CongKhai = "CongKhai"  # cả nhóm được xem
    GioiHan = "GioiHan"    # chỉ Trưởng nhóm và người được chỉ định


class TrangThaiDongBo(StrEnum):
    NoiBo = "NoiBo"            # chưa liên kết Google
    ChoDongBo = "ChoDongBo"
    DaDongBo = "DaDongBo"
    LoiDongBo = "LoiDongBo"
    ChoDoiSoat = "ChoDoiSoat"  # hai phía cùng sửa, cần đối soát
