from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import Team, User


class TeamSerializer(serializers.ModelSerializer):
    class Meta:
        model = Team
        fields = ["id", "name"]


class UserSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="get_full_name", read_only=True)
    password = serializers.CharField(write_only=True, required=False, validators=[validate_password])

    class Meta:
        model = User
        fields = [
            "id", "username", "first_name", "last_name", "full_name", "role",
            "phone", "team", "telegram_chat_id", "accepts_leads", "pbx_extension", "is_active", "last_login",
            "password",
        ]
        read_only_fields = ["last_login", "telegram_chat_id"]

    def validate_pbx_extension(self, value):
        value = value.strip()
        if value and not value.isdigit():
            raise serializers.ValidationError("Ichki raqam faqat raqamlardan iborat bo'lsin, masalan 101.")
        return value

    def create(self, validated_data):
        password = validated_data.pop("password", None)
        if not password:
            raise serializers.ValidationError({"password": "Yangi xodim uchun parol majburiy."})
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        for key, value in validated_data.items():
            setattr(instance, key, value)
        if password:
            instance.set_password(password)
        instance.save()
        return instance


class UserShortSerializer(serializers.ModelSerializer):
    """ROP bo'lmagan xodimlarga ko'rinadigan qisqa ma'lumot (masalan, ofis menejerini tanlash uchun)."""

    full_name = serializers.CharField(source="get_full_name", read_only=True)

    class Meta:
        model = User
        fields = ["id", "full_name", "role"]


class LoginSerializer(TokenObtainPairSerializer):
    """Login javobiga xodim ma'lumotini qo'shadi, frontend qaysi ekranni ochishni biladi."""

    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = UserSerializer(self.user).data
        return data


class LoginResponseSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField()
    user = UserSerializer()


class DeactivateSerializer(serializers.Serializer):
    transfer_to = serializers.PrimaryKeyRelatedField(queryset=User.objects.filter(is_active=True), required=False,
                                                     help_text="Lidlarni qabul qiladigan xodim")
