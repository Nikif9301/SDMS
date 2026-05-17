from django.contrib import admin
from .models import User, Folder, Document

admin.site.register(User)
admin.site.register(Folder)
admin.site.register(Document)