from sqlalchemy.ext.asyncio import AsyncSession
from models import File as FileModel
from collections import defaultdict
from fastapi import WebSocket
from sqlalchemy import select
from uuid import UUID


class FileManager:
    # project_id: [{name: str, text: str, timestamp: int}]
    def __init__(self):
        self.project_data: dict[UUID : list[dict]] = defaultdict(lambda: [])

    async def init_project_files(self, project_id: UUID, session: AsyncSession):
        # get project files
        files = await session.execute(
            select(FileModel).where(FileModel.project_id == project_id)
        )
        files_objects = files.scalars().all()
        files = []
        for file in files_objects:
            files.append(
                {
                    "name": file.name,
                    "text": file.text,
                    "id": file.id,
                    "crdt_changes": [],
                    "crdt_format": None,
                }
            )
        print("Initialized project files:", files)
        self.project_data[project_id] = files

    async def handle_file_rename(
        self, project_id: UUID, websocket: WebSocket, data: dict, sender=None
    ):
        await self.rename_file(project_id, data.get("old_name"), data.get("new_name"))

    async def handle_file_delete(
        self, project_id: UUID, websocket: WebSocket, data: dict, sender=None
    ):
        await self.delete_file(project_id, data.get("file_name"))

    async def handle_file_create(
        self, project_id: UUID, websocket: WebSocket, data: dict, sender=None
    ):
        await self.create_file(
            project_id, data.get("file_name"), data.get("file_content")
        )

    async def handle_file_update(
        self, project_id: UUID, websocket: WebSocket, data: dict, sender=None
    ):
        file_name = data.get("file_name")
        new_content = data.get("content")

        if len(new_content.split("\n")) >= 2000:
            message = {
                "type": "file-update-error",
                "file_name": file_name,
                "error": "File content is too long",
            }

            return message, True
        files = self.project_data.get(project_id)
        for file in files:
            if file["name"] == file_name:
                file["text"] = new_content

                break

        message = {
            "type": "file-update",
            "file_name": file_name,
            "content": new_content,
        }
        return message, False

    async def handle_save(self, project_id: UUID, session: AsyncSession):
        # get project files
        files = self.project_data.get(project_id)
        print(files)
        files_objects = await session.execute(
            select(FileModel).where(FileModel.project_id == project_id)
        )
        files_objects = files_objects.scalars().all()
        for file_data in files:
            if file_data.get("id") is None:  # create the file
                file = FileModel(
                    name=file_data["name"],
                    text=file_data["text"] or "",
                    project_id=project_id,
                )
                session.add(file)
            else:
                for file in files_objects:
                    if file.id == file_data["id"]:  # update the file
                        file.text = file_data["text"]
                        file.name = file_data["name"]
                        break
        for file in files_objects:
            if file.id is not None and not any(
                [f.get("id", "-1") == file.id for f in files]
            ):
                await session.delete(file)

        await session.commit()

    async def create_file(self, project_id: UUID, file_name: str, file_content: str):
        files = self.project_data.get(project_id)
        files.append(
            {
                "name": file_name,
                "text": file_content,
                "crdt_changes": [],
                "crdt_format": None,
            }
        )

    async def rename_file(self, project_id: UUID, old_name: str, new_name: str):
        files = self.project_data.get(project_id)
        for file in files:
            if file["name"] == old_name:
                file["name"] = new_name
                break

    async def delete_file(self, project_id: UUID, file_name: str):
        files = self.project_data.get(project_id)
        for file in files:
            if file["name"] == file_name:
                files.remove(file)
                break

    def get_file_entry(self, project_id: UUID, file_name: str):
        files = self.project_data.get(project_id)
        if not files:
            return None
        for file in files:
            if file.get("name") == file_name:
                return file
        return None

    def append_crdt_changes(self, project_id: UUID, file_name: str, changes, changes_format=None):
        file_entry = self.get_file_entry(project_id, file_name)
        if not file_entry:
            return
        if file_entry.get("crdt_changes") is None:
            file_entry["crdt_changes"] = []
        if changes:
            file_entry["crdt_changes"].extend(changes)
        if changes_format:
            file_entry["crdt_format"] = changes_format

    def set_crdt_changes_if_empty(self, project_id: UUID, file_name: str, changes, changes_format=None):
        file_entry = self.get_file_entry(project_id, file_name)
        if not file_entry:
            return
        if not file_entry.get("crdt_changes"):
            file_entry["crdt_changes"] = list(changes or [])
            file_entry["crdt_format"] = changes_format
