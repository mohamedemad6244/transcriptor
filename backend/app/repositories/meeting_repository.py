from sqlalchemy.orm import Session

from app.models.meeting_model import MeetingModel


class MeetingRepository:

    @staticmethod
    def create_meeting(db: Session, **fields):
        meeting = MeetingModel(**fields)

        db.add(meeting)
        db.commit()
        db.refresh(meeting)

        return meeting

    @staticmethod
    def get_all_meetings(db: Session):
        return db.query(MeetingModel).order_by(MeetingModel.created_at.desc()).all()

    @staticmethod
    def get_meeting_by_id(db: Session, meeting_id: str):
        return db.query(MeetingModel).filter(MeetingModel.id == meeting_id).first()

    @staticmethod
    def update_meeting(db: Session, meeting_id: str, data: dict):
        meeting = db.query(MeetingModel).filter(MeetingModel.id == meeting_id).first()
        if not meeting:
            return None

        for key, value in data.items():
            setattr(meeting, key, value)

        db.commit()
        db.refresh(meeting)

        return meeting

    @staticmethod
    def delete_meeting(db: Session, meeting_id: str):
        meeting = db.query(MeetingModel).filter(MeetingModel.id == meeting_id).first()
        if not meeting:
            return None

        db.delete(meeting)
        db.commit()

        return meeting
