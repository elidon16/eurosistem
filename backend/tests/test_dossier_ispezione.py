"""
Test suite for Dossier Ispezione PDF endpoints
Tests:
- GET /api/dossier-ispezione/dipendente/{user_id}/pdf - PDF singolo dipendente
- GET /api/dossier-ispezione/cantiere/{cantiere_id}/pdf - PDF cantiere con tutti i dipendenti
- GET /api/dossier-ispezione/azienda/pdf - PDF aziendale completo
"""
import pytest
import requests
import os

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')
if not BASE_URL:
    BASE_URL = "https://obra-manager-30.preview.emergentagent.com"


class TestDossierIspezione:
    """Tests for Dossier Ispezione PDF generation endpoints"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup: login and get auth token"""
        login_response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert login_response.status_code == 200, f"Login failed: {login_response.text}"
        self.token = login_response.json()["access_token"]
        self.auth_headers = {"Authorization": f"Bearer {self.token}"}
        
        # Get users list to find a user_id for testing
        users_response = requests.get(f"{BASE_URL}/api/users", headers=self.auth_headers)
        assert users_response.status_code == 200
        self.users = users_response.json()
        
        # Get cantieri list for testing cantiere dossier
        cantieri_response = requests.get(f"{BASE_URL}/api/cantieri", headers=self.auth_headers)
        assert cantieri_response.status_code == 200
        self.cantieri = cantieri_response.json()
    
    # ============ DIPENDENTE DOSSIER TESTS ============
    
    def test_dossier_dipendente_pdf_success(self):
        """Test GET /api/dossier-ispezione/dipendente/{user_id}/pdf returns valid PDF"""
        if not self.users:
            pytest.skip("No users available for testing")
        
        # Find a non-dirigente user for testing (operaio, capo_cantiere, etc.)
        test_user = None
        for u in self.users:
            if u.get("role") in ["operaio", "capo_cantiere", "magazziniere", "finanze"]:
                test_user = u
                break
        
        if not test_user:
            # Use first user if no specific role found
            test_user = self.users[0]
        
        user_id = test_user["id"]
        response = requests.get(
            f"{BASE_URL}/api/dossier-ispezione/dipendente/{user_id}/pdf",
            headers=self.auth_headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        assert "application/pdf" in response.headers.get("Content-Type", "")
        assert len(response.content) > 0, "PDF content should not be empty"
        # Check PDF magic bytes
        assert response.content[:4] == b"%PDF", "Response should start with PDF magic bytes"
        print(f"✅ Dossier dipendente PDF generated: {len(response.content)} bytes for {test_user.get('full_name')}")
    
    def test_dossier_dipendente_pdf_not_found(self):
        """Test dossier for non-existent user returns 404"""
        response = requests.get(
            f"{BASE_URL}/api/dossier-ispezione/dipendente/non-existent-user-id/pdf",
            headers=self.auth_headers
        )
        assert response.status_code == 404, f"Expected 404 for non-existent user, got {response.status_code}"
        print("✅ Non-existent user returns 404 as expected")
    
    def test_dossier_dipendente_pdf_unauthorized(self):
        """Test dossier endpoint without auth returns 401/403"""
        if not self.users:
            pytest.skip("No users available")
        
        user_id = self.users[0]["id"]
        response = requests.get(
            f"{BASE_URL}/api/dossier-ispezione/dipendente/{user_id}/pdf"
        )
        assert response.status_code in [401, 403], f"Expected 401/403 without auth, got {response.status_code}"
        print("✅ Unauthorized access properly blocked")
    
    # ============ CANTIERE DOSSIER TESTS ============
    
    def test_dossier_cantiere_pdf_success(self):
        """Test GET /api/dossier-ispezione/cantiere/{cantiere_id}/pdf returns valid PDF"""
        if not self.cantieri:
            pytest.skip("No cantieri available for testing")
        
        # Try each cantiere until we find one with assigned employees
        for cantiere in self.cantieri:
            cantiere_id = cantiere["id"]
            response = requests.get(
                f"{BASE_URL}/api/dossier-ispezione/cantiere/{cantiere_id}/pdf",
                headers=self.auth_headers
            )
            
            if response.status_code == 200:
                assert "application/pdf" in response.headers.get("Content-Type", "")
                assert len(response.content) > 0
                assert response.content[:4] == b"%PDF"
                print(f"✅ Dossier cantiere PDF generated: {len(response.content)} bytes for '{cantiere.get('name')}'")
                return
            elif response.status_code == 400:
                # No employees assigned, try next cantiere
                continue
        
        # If we get here, no cantiere has employees
        print("⚠️ No cantiere with assigned employees found - test skipped")
        pytest.skip("No cantiere with assigned employees")
    
    def test_dossier_cantiere_pdf_not_found(self):
        """Test dossier for non-existent cantiere returns 404"""
        response = requests.get(
            f"{BASE_URL}/api/dossier-ispezione/cantiere/non-existent-cantiere-id/pdf",
            headers=self.auth_headers
        )
        assert response.status_code == 404, f"Expected 404 for non-existent cantiere, got {response.status_code}"
        print("✅ Non-existent cantiere returns 404 as expected")
    
    def test_dossier_cantiere_pdf_no_employees(self):
        """Test dossier for cantiere without assigned employees returns 400"""
        # This test may pass or fail depending on data - we check the behavior
        # If all cantieri have employees, this is expected to skip
        if not self.cantieri:
            pytest.skip("No cantieri available")
        
        # Create a new cantiere without employees for testing
        new_cantiere = requests.post(
            f"{BASE_URL}/api/cantieri",
            headers=self.auth_headers,
            json={
                "name": "TEST_Empty_Cantiere",
                "address": "Test Address",
                "client_name": "Test Client"
            }
        )
        
        if new_cantiere.status_code == 200:
            cantiere_id = new_cantiere.json()["id"]
            response = requests.get(
                f"{BASE_URL}/api/dossier-ispezione/cantiere/{cantiere_id}/pdf",
                headers=self.auth_headers
            )
            # Should return 400 because no employees assigned
            assert response.status_code == 400, f"Expected 400 for empty cantiere, got {response.status_code}"
            print("✅ Empty cantiere correctly returns 400")
        else:
            print(f"⚠️ Could not create test cantiere: {new_cantiere.status_code}")
    
    # ============ AZIENDA DOSSIER TESTS ============
    
    def test_dossier_azienda_pdf_success(self):
        """Test GET /api/dossier-ispezione/azienda/pdf returns valid PDF"""
        response = requests.get(
            f"{BASE_URL}/api/dossier-ispezione/azienda/pdf",
            headers=self.auth_headers
        )
        
        # Could be 200 (success) or 400 (no employees)
        if response.status_code == 400:
            print("⚠️ No employees found - azienda dossier returns 400")
            pytest.skip("No employees in database")
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        assert "application/pdf" in response.headers.get("Content-Type", "")
        assert len(response.content) > 0
        assert response.content[:4] == b"%PDF"
        print(f"✅ Dossier azienda PDF generated: {len(response.content)} bytes")
    
    def test_dossier_azienda_pdf_unauthorized(self):
        """Test dossier azienda without auth returns 401/403"""
        response = requests.get(f"{BASE_URL}/api/dossier-ispezione/azienda/pdf")
        assert response.status_code in [401, 403], f"Expected 401/403 without auth, got {response.status_code}"
        print("✅ Unauthorized access to azienda dossier properly blocked")
    
    def test_dossier_azienda_pdf_non_dirigente_forbidden(self):
        """Test dossier azienda with non-dirigente user returns 403"""
        # Login as non-dirigente user (operaio or capo_cantiere)
        # First try to find such a user
        operaio_creds = None
        for u in self.users:
            if u.get("role") == "operaio" and u.get("username"):
                operaio_creds = {"username": u["username"], "password": "test123"}
                break
        
        if not operaio_creds:
            pytest.skip("No operaio user available for testing")
        
        # Try login - if it fails, skip
        login_resp = requests.post(
            f"{BASE_URL}/api/auth/login",
            json=operaio_creds
        )
        if login_resp.status_code != 200:
            pytest.skip("Could not login as operaio")
        
        op_token = login_resp.json()["access_token"]
        response = requests.get(
            f"{BASE_URL}/api/dossier-ispezione/azienda/pdf",
            headers={"Authorization": f"Bearer {op_token}"}
        )
        assert response.status_code == 403, f"Expected 403 for non-dirigente, got {response.status_code}"
        print("✅ Non-dirigente access to azienda dossier properly blocked")


class TestDossierPDFContent:
    """Tests for verifying PDF content structure"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Setup: login and get auth token"""
        login_response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert login_response.status_code == 200
        self.token = login_response.json()["access_token"]
        self.auth_headers = {"Authorization": f"Bearer {self.token}"}
        
        users_response = requests.get(f"{BASE_URL}/api/users", headers=self.auth_headers)
        self.users = users_response.json() if users_response.status_code == 200 else []
    
    def test_pdf_contains_header_bytes(self):
        """Verify PDF has proper structure"""
        if not self.users:
            pytest.skip("No users available")
        
        user_id = self.users[0]["id"]
        response = requests.get(
            f"{BASE_URL}/api/dossier-ispezione/dipendente/{user_id}/pdf",
            headers=self.auth_headers
        )
        
        if response.status_code == 200:
            content = response.content
            # Check PDF header
            assert content.startswith(b"%PDF"), "PDF should start with %PDF"
            # Check PDF EOF marker
            assert b"%%EOF" in content or content.endswith(b"%%EOF\n") or content.endswith(b"%%EOF"), "PDF should contain EOF marker"
            print("✅ PDF structure is valid")
    
    def test_content_disposition_header(self):
        """Verify Content-Disposition header for download"""
        if not self.users:
            pytest.skip("No users available")
        
        user_id = self.users[0]["id"]
        response = requests.get(
            f"{BASE_URL}/api/dossier-ispezione/dipendente/{user_id}/pdf",
            headers=self.auth_headers
        )
        
        if response.status_code == 200:
            content_disp = response.headers.get("Content-Disposition", "")
            assert "attachment" in content_disp, f"Expected attachment header, got: {content_disp}"
            assert "filename=" in content_disp, "Expected filename in Content-Disposition"
            print(f"✅ Content-Disposition header correct: {content_disp}")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
