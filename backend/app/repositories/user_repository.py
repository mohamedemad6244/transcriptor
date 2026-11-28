from sqlalchemy.orm import Session

from app.models.user_model import UserModel


class UserRepository:

    @staticmethod
    def count(db: Session) -> int:
        return db.query(UserModel).count()

    @staticmethod
    def create(db: Session, **fields):
        user = UserModel(**fields)
        db.add(user)
        db.commit()
        db.refresh(user)
        return user

    @staticmethod
    def get_all(db: Session):
        return db.query(UserModel).order_by(UserModel.created_at).all()

    @staticmethod
    def get_by_id(db: Session, user_id: int):
        return db.query(UserModel).filter(UserModel.id == user_id).first()

    @staticmethod
    def get_by_username(db: Session, username: str):
        return db.query(UserModel).filter(UserModel.username == username).first()

    @staticmethod
    def update(db: Session, user_id: int, data: dict):
        user = db.query(UserModel).filter(UserModel.id == user_id).first()
        if not user:
            return None
        for key, value in data.items():
            setattr(user, key, value)
        db.commit()
        db.refresh(user)
        return user

    @staticmethod
    def delete(db: Session, user_id: int):
        user = db.query(UserModel).filter(UserModel.id == user_id).first()
        if not user:
            return None
        db.delete(user)
        db.commit()
        return user
