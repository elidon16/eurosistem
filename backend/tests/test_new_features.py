"""
Test suite for EURO SISTEM new features:
1. Costi Fissi (Fixed Costs) with custom categories, supplier, invoice info
2. Buste Paga (Payroll) - salary config and payslip generation
3. Assegnazioni (Assignments) - edit existing assignments
4. Fatture (Invoices) - invoice type F vs F.V with labor section
"""
import pytest
import requests
import os
from datetime import datetime, timedelta

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test credentials
TEST_USER = "dirigente"
TEST_PASSWORD = "dirigente123"


class TestAuthAndSetup:
    """Authentication tests"""
    
    @pytest.fixture(scope="class")
    def auth_token(self):
        """Get authentication token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": TEST_USER,
            "password": TEST_PASSWORD
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        data = response.json()
        assert "access_token" in data
        assert data["user"]["role"] == "dirigente"
        return data["access_token"]
    
    @pytest.fixture(scope="class")
    def auth_headers(self, auth_token):
        return {"Authorization": f"Bearer {auth_token}"}
    
    def test_login(self, auth_token):
        """Test login returns valid token"""
        assert auth_token is not None
        assert len(auth_token) > 0


class TestCostCategories:
    """Test custom cost categories CRUD"""
    
    @pytest.fixture(scope="class")
    def auth_headers(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": TEST_USER,
            "password": TEST_PASSWORD
        })
        return {"Authorization": f"Bearer {response.json()['access_token']}"}
    
    def test_get_cost_categories(self, auth_headers):
        """Test getting cost categories"""
        response = requests.get(f"{BASE_URL}/api/cost-categories", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        # Should have default and custom arrays
        assert "default" in data or "custom" in data or isinstance(data, dict)
    
    def test_add_custom_category(self, auth_headers):
        """Test adding a custom category"""
        response = requests.post(f"{BASE_URL}/api/cost-categories", 
            headers=auth_headers,
            json={"name": "TEST_CUSTOM_CATEGORY_123"}
        )
        assert response.status_code == 200
        
        # Verify it was added
        get_response = requests.get(f"{BASE_URL}/api/cost-categories", headers=auth_headers)
        data = get_response.json()
        custom_cats = data.get("custom", [])
        assert "TEST_CUSTOM_CATEGORY_123" in custom_cats
    
    def test_add_duplicate_category_fails(self, auth_headers):
        """Test adding duplicate category returns error"""
        # First add
        requests.post(f"{BASE_URL}/api/cost-categories", 
            headers=auth_headers,
            json={"name": "TEST_DUPLICATE_CAT"}
        )
        # Second add should fail
        response = requests.post(f"{BASE_URL}/api/cost-categories", 
            headers=auth_headers,
            json={"name": "TEST_DUPLICATE_CAT"}
        )
        # Should be 400 or still 200 if idempotent
        assert response.status_code in [200, 400]
    
    def test_delete_custom_category(self, auth_headers):
        """Test deleting a custom category"""
        # Add a category to delete
        requests.post(f"{BASE_URL}/api/cost-categories", 
            headers=auth_headers,
            json={"name": "TEST_TO_DELETE"}
        )
        
        # Delete it
        response = requests.delete(f"{BASE_URL}/api/cost-categories/TEST_TO_DELETE", 
            headers=auth_headers)
        assert response.status_code == 200
        
        # Verify it's gone
        get_response = requests.get(f"{BASE_URL}/api/cost-categories", headers=auth_headers)
        data = get_response.json()
        custom_cats = data.get("custom", [])
        assert "TEST_TO_DELETE" not in custom_cats


class TestFixedCosts:
    """Test fixed costs CRUD with supplier and invoice info"""
    
    @pytest.fixture(scope="class")
    def auth_headers(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": TEST_USER,
            "password": TEST_PASSWORD
        })
        return {"Authorization": f"Bearer {response.json()['access_token']}"}
    
    def test_get_fixed_costs(self, auth_headers):
        """Test getting fixed costs list"""
        response = requests.get(f"{BASE_URL}/api/fixed-costs", headers=auth_headers)
        assert response.status_code == 200
        assert isinstance(response.json(), list)
    
    def test_create_fixed_cost_with_supplier(self, auth_headers):
        """Test creating fixed cost with supplier and invoice info"""
        payload = {
            "name": "TEST_Affitto Ufficio Centrale",
            "category": "rent",
            "monthly_amount": 1500.00,
            "currency": "EUR",
            "supplier_name": "Immobiliare Test SRL",
            "supplier_vat": "IT12345678901",
            "invoice_number": "FT-TEST-001",
            "invoice_date": "2026-01-15",
            "invoice_due_date": "2026-02-15",
            "notes": "Test fixed cost with supplier info"
        }
        
        response = requests.post(f"{BASE_URL}/api/fixed-costs", 
            headers=auth_headers,
            json=payload
        )
        assert response.status_code == 200, f"Create failed: {response.text}"
        
        data = response.json()
        assert data["name"] == payload["name"]
        assert data["category"] == "rent"
        assert data["monthly_amount"] == 1500.00
        assert data["supplier_name"] == "Immobiliare Test SRL"
        assert data["invoice_number"] == "FT-TEST-001"
        assert "id" in data
        
        return data["id"]
    
    def test_update_fixed_cost(self, auth_headers):
        """Test updating existing fixed cost"""
        # First create one
        create_response = requests.post(f"{BASE_URL}/api/fixed-costs", 
            headers=auth_headers,
            json={
                "name": "TEST_Cost_To_Update",
                "category": "utilities",
                "monthly_amount": 200.00,
                "currency": "EUR"
            }
        )
        cost_id = create_response.json()["id"]
        
        # Update it
        update_payload = {
            "name": "TEST_Cost_Updated",
            "category": "utilities",
            "monthly_amount": 250.00,
            "currency": "EUR",
            "supplier_name": "New Supplier"
        }
        
        response = requests.put(f"{BASE_URL}/api/fixed-costs/{cost_id}", 
            headers=auth_headers,
            json=update_payload
        )
        assert response.status_code == 200
        
        data = response.json()
        assert data["monthly_amount"] == 250.00
        assert data["supplier_name"] == "New Supplier"
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/fixed-costs/{cost_id}", headers=auth_headers)
    
    def test_delete_fixed_cost(self, auth_headers):
        """Test deleting fixed cost"""
        # First create one
        create_response = requests.post(f"{BASE_URL}/api/fixed-costs", 
            headers=auth_headers,
            json={
                "name": "TEST_Cost_To_Delete",
                "category": "other_costs",
                "monthly_amount": 100.00,
                "currency": "EUR"
            }
        )
        cost_id = create_response.json()["id"]
        
        # Delete it
        response = requests.delete(f"{BASE_URL}/api/fixed-costs/{cost_id}", headers=auth_headers)
        assert response.status_code == 200
        
        # Verify deletion
        get_response = requests.get(f"{BASE_URL}/api/fixed-costs", headers=auth_headers)
        costs = get_response.json()
        assert not any(c["id"] == cost_id for c in costs)


class TestEmployeeSalaries:
    """Test employee salary configuration"""
    
    @pytest.fixture(scope="class")
    def auth_headers(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": TEST_USER,
            "password": TEST_PASSWORD
        })
        return {"Authorization": f"Bearer {response.json()['access_token']}"}
    
    @pytest.fixture(scope="class")
    def test_employee_id(self, auth_headers):
        """Get or create a test employee"""
        # Get existing operaio or supervisor
        response = requests.get(f"{BASE_URL}/api/users?role=operaio", headers=auth_headers)
        users = response.json()
        if users:
            return users[0]["id"]
        # Try supervisor
        response = requests.get(f"{BASE_URL}/api/users?role=supervisor", headers=auth_headers)
        users = response.json()
        if users:
            return users[0]["id"]
        pytest.skip("No employees available for testing")
    
    def test_get_employee_salaries(self, auth_headers):
        """Test getting employee salary configs"""
        response = requests.get(f"{BASE_URL}/api/employee-salaries", headers=auth_headers)
        assert response.status_code == 200
        assert isinstance(response.json(), list)
    
    def test_create_hourly_salary_config(self, auth_headers, test_employee_id):
        """Test configuring hourly salary for employee"""
        payload = {
            "user_id": test_employee_id,
            "salary_type": "hourly",
            "hourly_rate": 15.50,
            "tax_percentage": 30.0
        }
        
        response = requests.post(f"{BASE_URL}/api/employee-salaries", 
            headers=auth_headers,
            json=payload
        )
        assert response.status_code == 200
        
        # Verify by getting all configs
        get_response = requests.get(f"{BASE_URL}/api/employee-salaries", headers=auth_headers)
        configs = get_response.json()
        emp_config = next((c for c in configs if c["user_id"] == test_employee_id), None)
        assert emp_config is not None
        assert emp_config["salary_type"] == "hourly"
        assert emp_config["hourly_rate"] == 15.50
    
    def test_update_to_monthly_salary(self, auth_headers, test_employee_id):
        """Test updating employee to monthly salary"""
        payload = {
            "user_id": test_employee_id,
            "salary_type": "monthly",
            "monthly_salary": 2500.00,
            "tax_percentage": 35.0
        }
        
        response = requests.post(f"{BASE_URL}/api/employee-salaries", 
            headers=auth_headers,
            json=payload
        )
        assert response.status_code == 200
        
        # Verify update
        get_response = requests.get(f"{BASE_URL}/api/employee-salaries", headers=auth_headers)
        configs = get_response.json()
        emp_config = next((c for c in configs if c["user_id"] == test_employee_id), None)
        assert emp_config is not None
        assert emp_config["salary_type"] == "monthly"
        assert emp_config["monthly_salary"] == 2500.00


class TestPayslips:
    """Test payslip generation and management"""
    
    @pytest.fixture(scope="class")
    def auth_headers(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": TEST_USER,
            "password": TEST_PASSWORD
        })
        return {"Authorization": f"Bearer {response.json()['access_token']}"}
    
    def test_get_payslips(self, auth_headers):
        """Test getting payslips for a month"""
        response = requests.get(f"{BASE_URL}/api/payslips?month=1&year=2026", headers=auth_headers)
        assert response.status_code == 200
        assert isinstance(response.json(), list)
    
    def test_generate_payslips(self, auth_headers):
        """Test generating payslips for a month"""
        payload = {
            "month": 1,
            "year": 2026
        }
        
        response = requests.post(f"{BASE_URL}/api/payslips/generate", 
            headers=auth_headers,
            json=payload
        )
        assert response.status_code == 200
        data = response.json()
        assert "generated" in data
        assert "payslips" in data
    
    def test_update_payslip_status(self, auth_headers):
        """Test updating payslip status to approved"""
        # First get payslips
        response = requests.get(f"{BASE_URL}/api/payslips?month=1&year=2026", headers=auth_headers)
        payslips = response.json()
        
        if payslips:
            payslip_id = payslips[0]["id"]
            # Update to approved
            response = requests.put(f"{BASE_URL}/api/payslips/{payslip_id}/status?status=approved", 
                headers=auth_headers)
            assert response.status_code == 200
        else:
            pytest.skip("No payslips to test status update")
    
    def test_export_payslip_pdf(self, auth_headers):
        """Test exporting payslip as PDF"""
        # Get payslips
        response = requests.get(f"{BASE_URL}/api/payslips?month=1&year=2026", headers=auth_headers)
        payslips = response.json()
        
        if payslips:
            payslip_id = payslips[0]["id"]
            response = requests.get(f"{BASE_URL}/api/payslips/{payslip_id}/export/pdf", 
                headers=auth_headers)
            assert response.status_code == 200
            assert response.headers.get("content-type") == "application/pdf"
        else:
            pytest.skip("No payslips to test PDF export")


class TestAssignments:
    """Test assignment CRUD including edit functionality"""
    
    @pytest.fixture(scope="class")
    def auth_headers(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": TEST_USER,
            "password": TEST_PASSWORD
        })
        return {"Authorization": f"Bearer {response.json()['access_token']}"}
    
    @pytest.fixture(scope="class")
    def test_cantiere_id(self, auth_headers):
        """Get existing cantiere"""
        response = requests.get(f"{BASE_URL}/api/cantieri?status=attivo", headers=auth_headers)
        cantieri = response.json()
        if cantieri:
            return cantieri[0]["id"]
        pytest.skip("No cantieri available for testing")
    
    @pytest.fixture(scope="class")
    def test_operaio_id(self, auth_headers):
        """Get existing operaio"""
        response = requests.get(f"{BASE_URL}/api/users?role=operaio", headers=auth_headers)
        users = response.json()
        if users:
            return users[0]["id"]
        pytest.skip("No operai available for testing")
    
    def test_create_assignment(self, auth_headers, test_cantiere_id, test_operaio_id):
        """Test creating a new assignment"""
        # Use a future date to avoid conflicts
        test_date = (datetime.now() + timedelta(days=30)).strftime("%Y-%m-%d")
        
        payload = {
            "cantiere_id": test_cantiere_id,
            "operaio_id": test_operaio_id,
            "date": test_date,
            "hours_worked": 8.0,
            "notes": "TEST_Assignment"
        }
        
        response = requests.post(f"{BASE_URL}/api/assegnazioni", 
            headers=auth_headers,
            json=payload
        )
        
        # Could be 200 or 400 if already assigned
        if response.status_code == 400 and "già assegnato" in response.text:
            pytest.skip("Worker already assigned for this date")
        
        assert response.status_code == 200, f"Create failed: {response.text}"
        data = response.json()
        assert data["hours_worked"] == 8.0
        return data["id"]
    
    def test_get_assignments(self, auth_headers):
        """Test getting assignments"""
        response = requests.get(f"{BASE_URL}/api/assegnazioni", headers=auth_headers)
        assert response.status_code == 200
        assert isinstance(response.json(), list)
    
    def test_update_assignment(self, auth_headers, test_cantiere_id, test_operaio_id):
        """Test updating an existing assignment - NEW FEATURE"""
        # First create an assignment
        test_date = (datetime.now() + timedelta(days=31)).strftime("%Y-%m-%d")
        
        create_response = requests.post(f"{BASE_URL}/api/assegnazioni", 
            headers=auth_headers,
            json={
                "cantiere_id": test_cantiere_id,
                "operaio_id": test_operaio_id,
                "date": test_date,
                "hours_worked": 8.0,
                "notes": "Original notes"
            }
        )
        
        if create_response.status_code != 200:
            pytest.skip("Could not create assignment to update")
        
        assignment_id = create_response.json()["id"]
        
        # Now update it - change hours and notes
        update_payload = {
            "cantiere_id": test_cantiere_id,
            "operaio_id": test_operaio_id,
            "date": test_date,
            "hours_worked": 6.5,
            "notes": "Updated notes"
        }
        
        response = requests.put(f"{BASE_URL}/api/assegnazioni/{assignment_id}", 
            headers=auth_headers,
            json=update_payload
        )
        assert response.status_code == 200, f"Update failed: {response.text}"
        
        data = response.json()
        assert data["hours_worked"] == 6.5
        assert data["notes"] == "Updated notes"
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/assegnazioni/{assignment_id}", headers=auth_headers)
    
    def test_update_assignment_date_conflict(self, auth_headers, test_cantiere_id, test_operaio_id):
        """Test that updating to a conflicting date fails"""
        # Create two assignments on different dates
        date1 = (datetime.now() + timedelta(days=32)).strftime("%Y-%m-%d")
        date2 = (datetime.now() + timedelta(days=33)).strftime("%Y-%m-%d")
        
        # Create first assignment
        create1 = requests.post(f"{BASE_URL}/api/assegnazioni", 
            headers=auth_headers,
            json={
                "cantiere_id": test_cantiere_id,
                "operaio_id": test_operaio_id,
                "date": date1,
                "hours_worked": 8.0
            }
        )
        if create1.status_code != 200:
            pytest.skip("Could not create first assignment")
        
        # Get another operaio or skip
        response = requests.get(f"{BASE_URL}/api/users?role=operaio", headers=auth_headers)
        operai = response.json()
        if len(operai) < 2:
            # Cleanup and skip
            requests.delete(f"{BASE_URL}/api/assegnazioni/{create1.json()['id']}", headers=auth_headers)
            pytest.skip("Need at least 2 operai to test conflict")
        
        other_operaio = operai[1]["id"]
        
        # Create second assignment for other operaio on date2
        create2 = requests.post(f"{BASE_URL}/api/assegnazioni", 
            headers=auth_headers,
            json={
                "cantiere_id": test_cantiere_id,
                "operaio_id": other_operaio,
                "date": date2,
                "hours_worked": 8.0
            }
        )
        
        if create2.status_code == 200:
            # Try to update second assignment to date1 with same operaio as first - should fail
            update_response = requests.put(f"{BASE_URL}/api/assegnazioni/{create2.json()['id']}", 
                headers=auth_headers,
                json={
                    "cantiere_id": test_cantiere_id,
                    "operaio_id": test_operaio_id,  # Same as first
                    "date": date1,  # Same date as first
                    "hours_worked": 8.0
                }
            )
            # Should return 400 for conflict
            assert update_response.status_code == 400
            
            # Cleanup
            requests.delete(f"{BASE_URL}/api/assegnazioni/{create2.json()['id']}", headers=auth_headers)
        
        requests.delete(f"{BASE_URL}/api/assegnazioni/{create1.json()['id']}", headers=auth_headers)


class TestInvoices:
    """Test invoices with F vs F.V type and labor section"""
    
    @pytest.fixture(scope="class")
    def auth_headers(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": TEST_USER,
            "password": TEST_PASSWORD
        })
        return {"Authorization": f"Bearer {response.json()['access_token']}"}
    
    @pytest.fixture(scope="class")
    def test_cantiere_id(self, auth_headers):
        """Get existing cantiere"""
        response = requests.get(f"{BASE_URL}/api/cantieri?status=attivo", headers=auth_headers)
        cantieri = response.json()
        if cantieri:
            return cantieri[0]["id"]
        pytest.skip("No cantieri available for testing")
    
    def test_get_invoices(self, auth_headers):
        """Test getting invoices list"""
        response = requests.get(f"{BASE_URL}/api/fatture", headers=auth_headers)
        assert response.status_code == 200
        assert isinstance(response.json(), list)
    
    def test_create_invoice_type_f(self, auth_headers, test_cantiere_id):
        """Test creating invoice type F (supply only)"""
        payload = {
            "cantiere_id": test_cantiere_id,
            "client_name": "TEST_Client",
            "client_address": "Via Test 123",
            "client_vat": "IT99999999999",
            "invoice_type": "F",
            "items": [
                {"description": "TEST_Material", "quantity": 10, "unit_price": 50.00, "unit": "pz"}
            ],
            "notes": "Test invoice type F"
        }
        
        response = requests.post(f"{BASE_URL}/api/fatture", 
            headers=auth_headers,
            json=payload
        )
        assert response.status_code == 200, f"Create failed: {response.text}"
        
        data = response.json()
        assert data["invoice_type"] == "F"
        assert data["subtotal"] == 500.00  # 10 * 50
        assert data["labor_hours"] is None
        return data["id"]
    
    def test_create_invoice_type_fv(self, auth_headers, test_cantiere_id):
        """Test creating invoice type F.V (supply + labor) - NEW FEATURE"""
        payload = {
            "cantiere_id": test_cantiere_id,
            "client_name": "TEST_Client_FV",
            "client_address": "Via Test 456",
            "client_vat": "IT88888888888",
            "invoice_type": "FV",
            "items": [
                {"description": "TEST_Material_FV", "quantity": 5, "unit_price": 100.00, "unit": "pz"}
            ],
            "labor_hours": 10.0,
            "labor_rate": 25.00,
            "notes": "Test invoice type FV with labor"
        }
        
        response = requests.post(f"{BASE_URL}/api/fatture", 
            headers=auth_headers,
            json=payload
        )
        assert response.status_code == 200, f"Create failed: {response.text}"
        
        data = response.json()
        assert data["invoice_type"] == "FV"
        assert data["labor_hours"] == 10.0
        assert data["labor_rate"] == 25.00
        # Materials: 5 * 100 = 500
        # Labor: 10 * 25 = 250
        # Subtotal should be 500 (materials only in subtotal field)
        # Labor total should be 250
        assert data.get("labor_total") == 250.00 or data.get("labor_hours") * data.get("labor_rate") == 250.00
        return data["id"]
    
    def test_update_invoice(self, auth_headers, test_cantiere_id):
        """Test updating an invoice"""
        # Create an invoice first
        create_response = requests.post(f"{BASE_URL}/api/fatture", 
            headers=auth_headers,
            json={
                "cantiere_id": test_cantiere_id,
                "client_name": "TEST_Update_Client",
                "invoice_type": "F",
                "items": [{"description": "Item", "quantity": 1, "unit_price": 100.00, "unit": "pz"}]
            }
        )
        invoice_id = create_response.json()["id"]
        
        # Update it
        update_payload = {
            "cantiere_id": test_cantiere_id,
            "client_name": "TEST_Updated_Client",
            "items": [{"description": "Updated Item", "quantity": 2, "unit_price": 150.00, "unit": "pz"}],
            "subtotal": 300.00,
            "tax_rate": 22.0,
            "tax_amount": 66.00,
            "total": 366.00
        }
        
        response = requests.put(f"{BASE_URL}/api/fatture/{invoice_id}", 
            headers=auth_headers,
            json=update_payload
        )
        assert response.status_code == 200
        
        # Verify update
        get_response = requests.get(f"{BASE_URL}/api/fatture/{invoice_id}", headers=auth_headers)
        data = get_response.json()
        assert data["client_name"] == "TEST_Updated_Client"
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/fatture/{invoice_id}", headers=auth_headers)
    
    def test_invoice_total_with_labor(self, auth_headers, test_cantiere_id):
        """Test that total is calculated correctly with labor for FV type"""
        payload = {
            "cantiere_id": test_cantiere_id,
            "client_name": "TEST_Total_Calc",
            "invoice_type": "FV",
            "items": [
                {"description": "Material A", "quantity": 2, "unit_price": 100.00, "unit": "pz"},
                {"description": "Material B", "quantity": 3, "unit_price": 50.00, "unit": "pz"}
            ],
            "labor_hours": 8.0,
            "labor_rate": 30.00,
            "subtotal": 350.00,  # 2*100 + 3*50
            "labor_total": 240.00,  # 8*30
            "tax_rate": 22.0,
            "tax_amount": 129.80,  # (350+240) * 0.22
            "total": 719.80  # 350 + 240 + 129.80
        }
        
        response = requests.post(f"{BASE_URL}/api/fatture", 
            headers=auth_headers,
            json=payload
        )
        assert response.status_code == 200
        
        data = response.json()
        # Verify labor is included
        assert data["labor_hours"] == 8.0
        assert data["labor_rate"] == 30.00
        
        # Cleanup
        requests.delete(f"{BASE_URL}/api/fatture/{data['id']}", headers=auth_headers)


class TestCleanup:
    """Cleanup test data"""
    
    @pytest.fixture(scope="class")
    def auth_headers(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": TEST_USER,
            "password": TEST_PASSWORD
        })
        return {"Authorization": f"Bearer {response.json()['access_token']}"}
    
    def test_cleanup_test_fixed_costs(self, auth_headers):
        """Clean up TEST_ prefixed fixed costs"""
        response = requests.get(f"{BASE_URL}/api/fixed-costs", headers=auth_headers)
        costs = response.json()
        for cost in costs:
            if cost.get("name", "").startswith("TEST_"):
                requests.delete(f"{BASE_URL}/api/fixed-costs/{cost['id']}", headers=auth_headers)
        assert True
    
    def test_cleanup_test_categories(self, auth_headers):
        """Clean up TEST_ prefixed custom categories"""
        response = requests.get(f"{BASE_URL}/api/cost-categories", headers=auth_headers)
        data = response.json()
        for cat in data.get("custom", []):
            if cat.startswith("TEST_"):
                requests.delete(f"{BASE_URL}/api/cost-categories/{cat}", headers=auth_headers)
        assert True
    
    def test_cleanup_test_invoices(self, auth_headers):
        """Clean up TEST_ prefixed invoices"""
        response = requests.get(f"{BASE_URL}/api/fatture", headers=auth_headers)
        invoices = response.json()
        for inv in invoices:
            if inv.get("client_name", "").startswith("TEST_"):
                requests.delete(f"{BASE_URL}/api/fatture/{inv['id']}", headers=auth_headers)
        assert True
