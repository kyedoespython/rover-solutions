from flask import Blueprint, current_app, flash, redirect, render_template, url_for, request
from flask_login import current_user, login_required, logout_user

auth_bp = Blueprint('auth', __name__)


@auth_bp.route('/auth', methods=['GET'])
def auth_page():
    return render_template('auth.html')


@auth_bp.route('/auth/logout', methods=['POST'])
@login_required
def logout():
    logout_user()
    flash('You have been logged out.', 'success')
    return redirect(url_for('home.home_route'))


@auth_bp.route('/api/profile-picture', methods=['POST'])
@login_required
def upload_profile_picture():
    if 'profile_picture' not in request.files:
        return 'No file provided', 400

    file = request.files['profile_picture']
    if file.filename == '':
        return 'Empty file', 400

    storage = current_app.config.get('SUPABASE')
    if storage is None:
        return 'Storage unavailable', 500

    try:
        # Use the user's unique id (or a random string) as the storage path.
        bucket_name = 'profile_pictures'
        storage.storage.from_(bucket_name).upload(
            f'users/{current_user.id}/{file.filename}',
            file.read(),
            file_options={'cacheControl': '3600s'},
        )
        return 'OK', 200
    except Exception as exc:
        current_app.logger.error('Profile picture upload failed: %s', exc)
        return 'Upload failed', 500


@auth_bp.route('/api/profile-picture/remove', methods=['DELETE'])
@login_required
def remove_profile_picture():
    storage = current_app.config.get('SUPABASE')
    if storage is None:
        return 'Storage unavailable', 500

    try:
        bucket_name = 'profile_pictures'
        storage.storage.from_(bucket_name).remove(
            [f'users/{current_user.id}/profile_picture.jpg'],
        )
        return 'OK', 200
    except Exception as exc:
        current_app.logger.error('Profile picture removal failed: %s', exc)
        return 'Remove failed', 500
